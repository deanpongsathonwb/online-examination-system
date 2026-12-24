/**
 * FontConfig.gs - Single source of truth for project-wide typography.
 * Configuration settings only (no functions, HTML, CSS, or logic).
 */
var FONT_CONFIG = {
  // Set to true to override the default Noto Sans Thai font below
  overrideDefault: false,

  // Update Google Fonts stylesheet URL here when overrideDefault is true
  googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&display=swap',

  // Update CSS font-family stack here when overrideDefault is true
  fontFamily: "'Noto Sans Thai', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};
