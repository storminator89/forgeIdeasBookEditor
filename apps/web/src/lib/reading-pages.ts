// The input to this module is the already sanitised output of prepareChapter.
// Measure with the same CSS, fonts and usable space as the visible leaf.
// Nothing here changes the chapter snapshot used by the exporters.
export type ReadingPage = { content: string; offset: number };

type Edge = { node: Text; end: number };
function breakpoints(element: Element): Edge[] {
  const edges: Edge[] = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode() as Text | null;
  while (current) {
    for (const match of current.data.matchAll(/\S+\s*/gu)) {
      // Allow long unbroken words and writing systems without spaces to wrap.
      if (match[0].length > 78) {
        let index = match.index;
        for (const c of match[0]) {
          index += c.length;
          edges.push({ node: current, end: index });
        }
      } else {
        edges.push({ node: current, end: match.index + match[0].length });
      }
    }
    current = walker.nextNode() as Text | null;
  }
  edges.pop();
  return edges;
}

// Split at the longest fitting word boundary. DOM Ranges retain nested
// emphasis, links and other formatting on both sides of the break.
function splitBlock(block: Element, fits: () => boolean) {
  if (!block.matches("p,blockquote,pre,div,h1,h2,h3,ul,ol")) return;
  const edges = breakpoints(block);
  if (!edges.length) return;
  const range = document.createRange();
  const piece = block.cloneNode(false) as Element;
  block.replaceWith(piece);
  // Removing a node moves live Range boundaries up into its parent.
  // Attach only after removal to keep the entire formatted prefix.
  range.setStart(block, 0);
  let lo = 0,
    hi = edges.length;
  function setEnd(index: number) {
    const { node, end } = edges[index];
    range.setEnd(node, end);
    piece.replaceChildren(range.cloneContents());
  }
  while (lo < hi) {
    const i = Math.floor((lo + hi) / 2);
    setEnd(i);
    if (fits()) lo = i + 1;
    else hi = i;
  }
  if (!lo) {
    piece.replaceWith(block);
    return;
  }
  setEnd(lo - 1);
  // Avoid a single dangling line above a break if a fresh leaf is possible.
  if (
    piece.previousElementSibling &&
    piece.getBoundingClientRect().height < parseFloat(getComputedStyle(piece).lineHeight) * 1.5
  ) {
    piece.replaceWith(block);
    return;
  }
  const tail = block.cloneNode(false) as Element;
  range.collapse(false);
  range.setEnd(block, block.childNodes.length);
  tail.append(range.cloneContents());
  if (block.tagName === "OL")
    tail.setAttribute(
      "start",
      String((Number(block.getAttribute("start")) || 1) + block.children.length - tail.children.length),
    );
  return tail;
}

export async function paginateChapter(
  html: string,
  area: HTMLElement,
  signal: AbortSignal,
): Promise<ReadingPage[]> {
  const elements = document.createElement("template");
  elements.innerHTML = html;
  // Do not fetch any external resources just to determine the layout.
  const localImages = Array.from(elements.content.querySelectorAll("img")).filter((image) => {
    const url = image.getAttribute("src") || "";
    return url.startsWith("/api/uploads/") || url.startsWith("/atelier/");
  });
  await Promise.all(
    localImages.map(async (img) => {
      const loaded = new Image();
      loaded.src = img.getAttribute("src")!;
      await loaded.decode().catch(() => {});
    }),
  );
  signal.throwIfAborted();

  const root = document.createElement("div");
  root.className = "book-typeset has-drop-cap";
  area.append(root);
  const height = area.clientHeight - 2;
  const fits = () => root.getBoundingClientRect().height <= height;
  const pages: ReadingPage[] = [];
  let offset = 0;
  function finish() {
    pages.push({ content: root.innerHTML, offset });
    offset += Math.max(1, root.textContent.length + root.querySelectorAll("img,br,hr").length);
    root.replaceChildren();
    root.classList.remove("has-drop-cap");
  }
  try {
    let lastYield = performance.now();
    const pending = Array.from(elements.content.children).reverse();
    while (pending.length) {
      signal.throwIfAborted();
      const block = pending.pop()!;
      root.append(block);
      if (!fits()) {
        const remainder = splitBlock(block, fits);
        if (remainder) pending.push(remainder);
        else if (block.previousElementSibling) {
          block.remove();
          pending.push(block);
          const last = root.lastElementChild;
          if (last?.matches("h1,h2,h3") && last.previousElementSibling) {
            last.remove();
            pending.push(last);
          }
        }
        // Unbreakable elements keep the normal scrolling fallback on a
        // dedicated leaf. In particular never drop a drawing or a table.
        finish();
      }
      if (performance.now() - lastYield > 14) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        lastYield = performance.now();
      }
    }
    if (root.childNodes.length || !pages.length) finish();
    return pages;
  } finally {
    root.remove();
  }
}
