// Page2MD conversion helpers (synced from the deployed worker).
// Preserve superscript/subscript semantics in Markdown output:
// Turndown otherwise drops <sup>/<sub> tags, turning e.g. x<sup>2</sup>
// and H<sub>2</sub>O into plain "x2" / "H2O".
export function addSupSubRules(turndownService) {
  turndownService.addRule("superscript", {
    filter: "sup",
    replacement: (content) => (content ? `<sup>${content}</sup>` : ""),
  });
  turndownService.addRule("subscript", {
    filter: "sub",
    replacement: (content) => (content ? `<sub>${content}</sub>` : ""),
  });
  return turndownService;
}
