/** @jsx h */
/** @jsxFrag Fragment */
import { ComponentChildren, h } from "preact";

/** A "⋯" button that folds rarely used or destructive actions away. */
export default function MoreMenu(
  { children, label = "Más acciones" }: {
    children: ComponentChildren;
    label?: string;
  },
) {
  return (
    <details
      class="more-menu"
      onClick={(e) => {
        // Close after choosing an action inside the panel.
        const target = e.target as HTMLElement;
        if (target.closest(".more-panel button")) {
          (e.currentTarget as HTMLDetailsElement).removeAttribute("open");
        }
      }}
    >
      <summary aria-label={label}>
        <span aria-hidden="true">⋯</span>
      </summary>
      <div class="more-panel">{children}</div>
    </details>
  );
}
