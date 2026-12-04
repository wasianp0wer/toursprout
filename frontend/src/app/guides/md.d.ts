// The application builder's `.md` loader (angular.json) imports Markdown as a string.
declare module '*.md' {
  const text: string;
  export default text;
}
