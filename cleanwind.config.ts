export default {
  imports: true,
  tailwind: true,
  removeDuplicateImports: true,
  removeDuplicateClasses: true,
  sortImports: true,
  sortTailwindClasses: true,
  detectConflicts: true,
  include: ["src/**/*.{js,jsx,ts,tsx}"],
  exclude: ["node_modules", ".next", "dist"]
};
