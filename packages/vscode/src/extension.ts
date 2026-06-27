import * as path from "node:path";
import {
  ImportCleaner,
  TailwindCleaner,
  check,
  fix,
  loadConfig,
  type Conflict,
  type CleanwindConfig
} from "@cleanwind/core";
import * as vscode from "vscode";

const supportedLanguages = new Set([
  "javascript",
  "javascriptreact",
  "typescript",
  "typescriptreact"
]);

const conflictDiagnosticCode = "cleanwind.tailwindConflict";
const diagnosticSource = "cleanwind";

interface WorkspaceContext {
  cwd: string;
  configPath?: string;
}

interface DocumentCleanResult {
  output: string;
  conflicts: Conflict[];
}

interface CleanwindSettings {
  formatOnSave: boolean;
  configPath?: string;
}

export function activate(context: vscode.ExtensionContext): void {
  const diagnostics = vscode.languages.createDiagnosticCollection("cleanwind");
  const diagnosticController = new DiagnosticController(diagnostics);
  const codeActionProvider = new CleanwindCodeActionProvider();

  context.subscriptions.push(
    diagnostics,
    vscode.commands.registerCommand("cleanwind.fixCurrentFile", () =>
      runEditorCommand("fix", diagnosticController)
    ),
    vscode.commands.registerCommand("cleanwind.checkCurrentFile", () =>
      runEditorCommand("check", diagnosticController)
    ),
    vscode.commands.registerCommand("cleanwind.fixWorkspace", () =>
      runWorkspaceCommand("fix", diagnosticController)
    ),
    vscode.commands.registerCommand("cleanwind.checkWorkspace", () =>
      runWorkspaceCommand("check", diagnosticController)
    ),
    vscode.workspace.onDidOpenTextDocument((document) => diagnosticController.update(document)),
    vscode.workspace.onDidChangeTextDocument((event) =>
      diagnosticController.scheduleUpdate(event.document)
    ),
    vscode.workspace.onDidCloseTextDocument((document) => diagnostics.delete(document.uri)),
    vscode.workspace.onWillSaveTextDocument((event) => {
      if (!isSupportedDocument(event.document) || !readSettings().formatOnSave) {
        return;
      }

      event.waitUntil(formatOnSave(event.document, diagnosticController));
    }),
    vscode.languages.registerCodeActionsProvider(
      [...supportedLanguages],
      codeActionProvider,
      CleanwindCodeActionProvider.metadata
    )
  );

  for (const document of vscode.workspace.textDocuments) {
    void diagnosticController.update(document);
  }
}

export function deactivate(): void {
  // VS Code disposes subscriptions registered in activate().
}

class DiagnosticController {
  private readonly pendingUpdates = new Map<string, NodeJS.Timeout>();

  constructor(private readonly diagnostics: vscode.DiagnosticCollection) {}

  scheduleUpdate(document: vscode.TextDocument): void {
    const key = document.uri.toString();
    const existing = this.pendingUpdates.get(key);

    if (existing) {
      clearTimeout(existing);
    }

    this.pendingUpdates.set(
      key,
      setTimeout(() => {
        this.pendingUpdates.delete(key);
        void this.update(document);
      }, 250)
    );
  }

  async update(document: vscode.TextDocument): Promise<void> {
    if (!isSupportedDocument(document)) {
      this.diagnostics.delete(document.uri);
      return;
    }

    const workspace = getWorkspaceContext(document.uri);
    if (!workspace) {
      this.diagnostics.delete(document.uri);
      return;
    }

    try {
      const config = await loadConfig(workspace.cwd, workspace.configPath);
      const result = cleanDocument(document, config);
      this.diagnostics.set(
        document.uri,
        result.conflicts.map((conflict) => toDiagnostic(document, conflict))
      );
    } catch (error) {
      this.diagnostics.delete(document.uri);
      console.error("cleanwind diagnostics failed", error);
    }
  }
}

class CleanwindCodeActionProvider implements vscode.CodeActionProvider {
  static readonly metadata: vscode.CodeActionProviderMetadata = {
    providedCodeActionKinds: [vscode.CodeActionKind.QuickFix, vscode.CodeActionKind.SourceFixAll]
  };

  provideCodeActions(
    document: vscode.TextDocument,
    _range: vscode.Range,
    context: vscode.CodeActionContext
  ): vscode.CodeAction[] {
    const conflictDiagnostics = context.diagnostics.filter(isCleanwindConflictDiagnostic);
    const actions: vscode.CodeAction[] = [];

    if (conflictDiagnostics.length > 0) {
      const action = new vscode.CodeAction(
        "Run cleanwind fix for this file",
        vscode.CodeActionKind.QuickFix
      );
      action.command = {
        command: "cleanwind.fixCurrentFile",
        title: "Run cleanwind fix for this file"
      };
      action.diagnostics = conflictDiagnostics;
      action.isPreferred = true;
      actions.push(action);
    }

    const fixAll = new vscode.CodeAction(
      "Run cleanwind fix for this file",
      vscode.CodeActionKind.SourceFixAll
    );
    fixAll.command = {
      command: "cleanwind.fixCurrentFile",
      title: "Run cleanwind fix for this file"
    };
    actions.push(fixAll);

    return isSupportedDocument(document) ? actions : [];
  }
}

async function runEditorCommand(
  mode: "check" | "fix",
  diagnostics: DiagnosticController
): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor || !isSupportedDocument(editor.document)) {
    void vscode.window.showWarningMessage("Cleanwind: open a JavaScript or TypeScript file first.");
    return;
  }

  const workspace = getWorkspaceContext(editor.document.uri);
  if (!workspace) {
    void vscode.window.showWarningMessage("Cleanwind: current file is not inside a workspace.");
    return;
  }

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: mode === "fix" ? "Cleanwind: fixing current file" : "Cleanwind: checking current file",
      cancellable: false
    },
    async () => {
      const config = await loadConfig(workspace.cwd, workspace.configPath);
      const result = cleanDocument(editor.document, config);

      if (mode === "fix" && result.output !== editor.document.getText()) {
        await replaceDocument(editor, result.output);
      }

      await diagnostics.update(editor.document);
      reportDocumentResult(mode, result, editor.document.getText());
    }
  );
}

async function runWorkspaceCommand(
  mode: "check" | "fix",
  diagnostics: DiagnosticController
): Promise<void> {
  const folder = getActiveWorkspaceFolder();
  if (!folder) {
    void vscode.window.showWarningMessage("Cleanwind: open a workspace folder first.");
    return;
  }

  const workspace = getWorkspaceContext(folder.uri);
  if (!workspace) {
    return;
  }

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: mode === "fix" ? "Cleanwind: fixing workspace" : "Cleanwind: checking workspace",
      cancellable: false
    },
    async () => {
      if (mode === "fix") {
        const result = await fix({ ...toRunOptions(workspace), write: true });
        await refreshOpenDiagnostics(diagnostics);
        void vscode.window.showInformationMessage(
          `Cleanwind fixed ${result.writtenFiles.length} file(s). ${formatConflictCount(result.conflicts.length)}`
        );
        return;
      }

      const result = await check(toRunOptions(workspace));
      await refreshOpenDiagnostics(diagnostics);
      const message = result.ok
        ? "Cleanwind: workspace is clean."
        : `Cleanwind: ${result.changedFiles.length} file(s) need cleanup. ${formatConflictCount(result.conflicts.length)}`;
      void vscode.window.showInformationMessage(message);
    }
  );
}

function toRunOptions(workspace: WorkspaceContext): { cwd: string; configPath?: string } {
  return {
    cwd: workspace.cwd,
    ...(workspace.configPath ? { configPath: workspace.configPath } : {})
  };
}

async function formatOnSave(
  document: vscode.TextDocument,
  diagnostics: DiagnosticController
): Promise<vscode.TextEdit[]> {
  const workspace = getWorkspaceContext(document.uri);
  if (!workspace) {
    return [];
  }

  const config = await loadConfig(workspace.cwd, workspace.configPath);
  const result = cleanDocument(document, config);
  await diagnostics.update(document);

  if (result.output === document.getText()) {
    return [];
  }

  return [vscode.TextEdit.replace(fullDocumentRange(document), result.output)];
}

function cleanDocument(
  document: vscode.TextDocument,
  config: CleanwindConfig
): DocumentCleanResult {
  const filePath = document.uri.fsPath;
  const source = document.getText();
  let output = source;
  let conflicts: Conflict[] = [];

  if (config.imports) {
    output = ImportCleaner.fix({ filePath, source: output, config }).output;
  }

  if (config.tailwind) {
    const result = TailwindCleaner.fix({ filePath, source: output, config });
    output = result.output;
    conflicts = result.conflicts ?? [];
  }

  return { output, conflicts };
}

async function replaceDocument(editor: vscode.TextEditor, output: string): Promise<void> {
  await editor.edit((edit) => {
    edit.replace(fullDocumentRange(editor.document), output);
  });
}

function fullDocumentRange(document: vscode.TextDocument): vscode.Range {
  const lastLine = document.lineAt(Math.max(document.lineCount - 1, 0));
  return new vscode.Range(new vscode.Position(0, 0), lastLine.range.end);
}

function toDiagnostic(document: vscode.TextDocument, conflict: Conflict): vscode.Diagnostic {
  const line = Math.min(Math.max(conflict.line - 1, 0), document.lineCount - 1);
  const range = document.lineAt(line).range;
  const diagnostic = new vscode.Diagnostic(
    range,
    conflict.suggestion,
    vscode.DiagnosticSeverity.Warning
  );

  diagnostic.source = diagnosticSource;
  diagnostic.code = conflictDiagnosticCode;

  return diagnostic;
}

function isCleanwindConflictDiagnostic(diagnostic: vscode.Diagnostic): boolean {
  return diagnostic.source === diagnosticSource && diagnostic.code === conflictDiagnosticCode;
}

function isSupportedDocument(document: vscode.TextDocument): boolean {
  return document.uri.scheme === "file" && supportedLanguages.has(document.languageId);
}

function getWorkspaceContext(uri: vscode.Uri): WorkspaceContext | undefined {
  const folder = vscode.workspace.getWorkspaceFolder(uri) ?? getActiveWorkspaceFolder();
  if (!folder) {
    return undefined;
  }

  const settings = readSettings(folder.uri);
  return {
    cwd: folder.uri.fsPath,
    ...(settings.configPath
      ? { configPath: path.resolve(folder.uri.fsPath, settings.configPath) }
      : {})
  };
}

function getActiveWorkspaceFolder(): vscode.WorkspaceFolder | undefined {
  const activeUri = vscode.window.activeTextEditor?.document.uri;
  if (activeUri) {
    const folder = vscode.workspace.getWorkspaceFolder(activeUri);
    if (folder) {
      return folder;
    }
  }

  return vscode.workspace.workspaceFolders?.[0];
}

function readSettings(scope?: vscode.ConfigurationScope): CleanwindSettings {
  const configuration = vscode.workspace.getConfiguration("cleanwind", scope);
  const configPath = configuration.get<string | null>("configPath", null);

  return {
    formatOnSave: configuration.get<boolean>("formatOnSave", false),
    ...(configPath ? { configPath } : {})
  };
}

function reportDocumentResult(
  mode: "check" | "fix",
  result: DocumentCleanResult,
  currentSource: string
): void {
  const changed = result.output !== currentSource;
  const conflicts = formatConflictCount(result.conflicts.length);

  if (mode === "fix") {
    void vscode.window.showInformationMessage(`Cleanwind fixed current file. ${conflicts}`);
    return;
  }

  const message = changed
    ? `Cleanwind: current file needs cleanup. ${conflicts}`
    : `Cleanwind: current file is clean. ${conflicts}`;
  void vscode.window.showInformationMessage(message);
}

function formatConflictCount(count: number): string {
  return count === 1 ? "1 conflict found." : `${count} conflicts found.`;
}

async function refreshOpenDiagnostics(diagnostics: DiagnosticController): Promise<void> {
  await Promise.all(vscode.workspace.textDocuments.map((document) => diagnostics.update(document)));
}
