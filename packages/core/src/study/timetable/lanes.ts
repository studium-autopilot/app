/**
 * Side-by-side lanes for overlapping boxes in a day column. Boxes that overlap form a group; each box takes the lowest free lane
 * and the group's lane count is its widest point. Placeholders (a course that starts in a later week) never split a real box:
 * a placeholder group that overlaps real boxes moves aside to a narrow strip, and those real groups leave room for it.
 */
export interface LaneBox {
  day: string;
  start: number;
  end: number;
  placeholder: boolean;
}

export interface LaneLayout {
  lane: number;
  lanes: number;
  /** A placeholder drawn narrow at the right edge. */
  aside: boolean;
  /** A real box that leaves the right edge free for a placeholder. */
  leaveRoom: boolean;
}

interface Node {
  box: LaneBox;
  layout: LaneLayout;
}

function groupsOf(nodes: readonly Node[]): Node[][] {
  const groups: Node[][] = [];
  const days = new Set(nodes.map((node) => node.box.day));
  for (const day of days) {
    const sorted = nodes
      .filter((node) => node.box.day === day)
      .sort((a, b) => a.box.start - b.box.start || b.box.end - a.box.end);
    let group: Node[] = [];
    let groupEnd = -1;
    const close = () => {
      if (!group.length) return;
      const lanes = Math.max(...group.map((node) => node.layout.lane)) + 1;
      for (const node of group) node.layout.lanes = lanes;
      groups.push(group);
    };
    for (const node of sorted) {
      if (group.length && node.box.start >= groupEnd) {
        close();
        group = [];
        groupEnd = -1;
      }
      const taken = new Set(group.filter((other) => other.box.end > node.box.start).map((other) => other.layout.lane));
      let lane = 0;
      while (taken.has(lane)) lane++;
      node.layout.lane = lane;
      group.push(node);
      groupEnd = Math.max(groupEnd, node.box.end);
    }
    close();
  }
  return groups;
}

const overlaps = (a: LaneBox, b: LaneBox) => a.day === b.day && a.start < b.end && b.start < a.end;

/** Layout per box, in input order. */
export function layoutLanes(boxes: readonly LaneBox[]): LaneLayout[] {
  const nodes: Node[] = boxes.map((box) => ({ box, layout: { lane: 0, lanes: 1, aside: false, leaveRoom: false } }));
  const realGroups = groupsOf(nodes.filter((node) => !node.box.placeholder));
  const placeholderGroups = groupsOf(nodes.filter((node) => node.box.placeholder));
  for (const group of placeholderGroups) {
    const touched = realGroups.filter((real) => real.some((r) => group.some((p) => overlaps(r.box, p.box))));
    if (!touched.length) continue;
    for (const node of group) node.layout.aside = true;
    for (const real of touched) for (const node of real) node.layout.leaveRoom = true;
  }
  return nodes.map((node) => node.layout);
}
