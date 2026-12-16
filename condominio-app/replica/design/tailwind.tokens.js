// Generado desde tokens.json. Úsalo en tailwind.config: presets: [require('./replica/design/tailwind.tokens.js')]
// Los componentes usan clases de rol (bg-surface, text-text-muted), nunca hex.
module.exports = {
  "theme": {
    "extend": {
      "colors": {
        "bg": "var(--color-bg)",
        "surface": "var(--color-surface)",
        "border": "var(--color-border)",
        "border-input": "var(--color-border-input)",
        "text": "var(--color-text)",
        "text-muted": "var(--color-text-muted)",
        "accent": "var(--color-accent)",
        "accent-soft": "var(--color-accent-soft)",
        "on-accent": "var(--color-on-accent)",
        "danger": "var(--color-danger)",
        "danger-soft": "var(--color-danger-soft)",
        "on-danger": "var(--color-on-danger)",
        "success": "var(--color-success)",
        "success-soft": "var(--color-success-soft)",
        "on-success": "var(--color-on-success)",
        "warning": "var(--color-warning)",
        "warning-soft": "var(--color-warning-soft)",
        "focus": "var(--color-focus)",
        "caseta-bg": "var(--color-caseta-bg)",
        "caseta-surface": "var(--color-caseta-surface)",
        "caseta-text": "var(--color-caseta-text)",
        "caseta-text-muted": "var(--color-caseta-text-muted)",
        "caseta-ok": "var(--color-caseta-ok)",
        "caseta-no": "var(--color-caseta-no)",
        "caseta-alerta": "var(--color-caseta-alerta)",
        "on-caseta": "var(--color-on-caseta)"
      },
      "fontSize": {
        "sm": [
          "var(--text-sm)",
          {
            "lineHeight": "var(--leading-sm)",
            "fontWeight": "var(--weight-sm)"
          }
        ],
        "base": [
          "var(--text-base)",
          {
            "lineHeight": "var(--leading-base)",
            "fontWeight": "var(--weight-base)"
          }
        ],
        "lg": [
          "var(--text-lg)",
          {
            "lineHeight": "var(--leading-lg)",
            "fontWeight": "var(--weight-lg)"
          }
        ],
        "xl": [
          "var(--text-xl)",
          {
            "lineHeight": "var(--leading-xl)",
            "fontWeight": "var(--weight-xl)"
          }
        ],
        "display": [
          "var(--text-display)",
          {
            "lineHeight": "var(--leading-display)",
            "fontWeight": "var(--weight-display)"
          }
        ],
        "caseta": [
          "var(--text-caseta)",
          {
            "lineHeight": "var(--leading-caseta)",
            "fontWeight": "var(--weight-caseta)"
          }
        ]
      },
      "fontFamily": {
        "sans": [
          "var(--font-sans)"
        ],
        "mono": [
          "var(--font-mono)"
        ]
      },
      "borderRadius": {
        "sm": "var(--radius-sm)",
        "md": "var(--radius-md)",
        "lg": "var(--radius-lg)",
        "pill": "var(--radius-pill)"
      },
      "boxShadow": {
        "card": "var(--shadow-card)",
        "pop": "var(--shadow-pop)"
      },
      "minHeight": {
        "touch": "var(--touch-min)"
      },
      "minWidth": {
        "touch": "var(--touch-min)"
      }
    }
  }
};
