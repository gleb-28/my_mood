import {
  MOOD_GRAPH_AREA_SELECTOR,
  MOOD_GRAPH_GRADIENT_ID_PREFIX,
  MOOD_GRAPH_LINE_SELECTOR,
  MOOD_GRAPH_POINT_SELECTOR,
  MOOD_GRAPH_SVG_NS,
} from './mood-graph.constants';

let nextGradientId = 0;

/** Creates a unique SVG gradient id for one mood graph instance. */
export function createMoodGraphGradientId(): string {
  return `${MOOD_GRAPH_GRADIENT_ID_PREFIX}-${++nextGradientId}`;
}

/**
 * Colors each mood graph point by its entry's mood and strokes the line and
 * area with a horizontal SVG gradient using the same colors.
 */
export function applyMoodGraphColors(
  container: HTMLElement,
  colors: readonly string[],
  gradientId: string,
): void {
  const svg = container.querySelector<SVGSVGElement>('svg');
  if (!svg) return;

  removeMoodGraphGradient(container, gradientId);

  const points = Array.from(svg.querySelectorAll<SVGLineElement>(MOOD_GRAPH_POINT_SELECTOR));
  points.forEach((point, index) => {
    const color = colors[index];
    if (color) point.style.stroke = color;
  });

  const line = svg.querySelector<SVGPathElement>(MOOD_GRAPH_LINE_SELECTOR);
  if (!line || points.length === 0) return;

  const areas = svg.querySelectorAll<SVGPathElement>(MOOD_GRAPH_AREA_SELECTOR);
  const firstX = Number(points[0].getAttribute('x1'));
  const lastX = Number(points[points.length - 1].getAttribute('x1'));
  if (points.length === 1 || firstX === lastX) {
    const color = colors[0];
    if (!color) return;
    line.style.stroke = color;
    areas.forEach((area) => {
      area.style.fill = color;
    });
    return;
  }

  const gradient = createMoodGradient(container.ownerDocument, gradientId, firstX, lastX);
  points.forEach((point, index) => {
    const color = colors[index];
    if (!color) return;
    const x = Number(point.getAttribute('x1'));
    const offset = ((x - firstX) / (lastX - firstX)) * 100;
    gradient.appendChild(createGradientStop(container.ownerDocument, offset, color));
  });

  const defs = container.ownerDocument.createElementNS(MOOD_GRAPH_SVG_NS, 'defs');
  defs.appendChild(gradient);
  svg.insertBefore(defs, svg.firstChild);

  const paint = `url(#${gradientId})`;
  line.style.stroke = paint;
  areas.forEach((area) => {
    area.style.fill = paint;
  });
}

/** Removes the generated gradient (if still present) during component teardown. */
export function removeMoodGraphGradient(
  container: HTMLElement | undefined,
  gradientId: string,
): void {
  const gradient = container?.querySelector(`#${gradientId}`);
  gradient?.parentElement?.remove();
}

function createMoodGradient(
  doc: Document,
  gradientId: string,
  firstX: number,
  lastX: number,
): SVGLinearGradientElement {
  const gradient = doc.createElementNS(MOOD_GRAPH_SVG_NS, 'linearGradient');
  gradient.id = gradientId;
  gradient.setAttribute('gradientUnits', 'userSpaceOnUse');
  gradient.setAttribute('x1', String(firstX));
  gradient.setAttribute('y1', '0');
  gradient.setAttribute('x2', String(lastX));
  gradient.setAttribute('y2', '0');
  return gradient;
}

function createGradientStop(doc: Document, offset: number, color: string): SVGStopElement {
  const stop = doc.createElementNS(MOOD_GRAPH_SVG_NS, 'stop');
  stop.setAttribute('offset', `${offset.toFixed(4)}%`);
  stop.setAttribute('style', `stop-color: ${color}`);
  return stop;
}
