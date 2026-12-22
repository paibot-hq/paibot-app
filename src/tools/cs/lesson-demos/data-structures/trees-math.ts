// The logic of the trees demos (./trees.tsx): one walk around a binary tree with the three moments at which a node can be written
// down, and a binary search tree being built and searched. Nodes have the shape kit.tsx's treeGraph draws.

export interface TreeNode { key: string; label?: string; left?: TreeNode | null; right?: TreeNode | null }
const node = (key: string, left: TreeNode | null = null, right: TreeNode | null = null, label = key): TreeNode => ({ key, label, left, right });

// walk: the letters of the lesson's first tree, and the tree of (8－2)×3.
export const LETTERS = node('A', node('B', node('D'), node('E')), node('C', null, node('F')));
export const FORMULA = node('mul', node('sub', node('8'), node('2'), '－'), node('3'), '×');

// Walking around the tree passes each node three times: on arriving (1), back from the left (2), back from the right (3).
export type Visit = 1 | 2 | 3;
export type Order = 'pre' | 'in' | 'post';
export const RECORDS: Record<Order, Visit> = { pre: 1, in: 2, post: 3 };
export interface Pass { key: string; label: string; visit: Visit; child: boolean }
export function tour(tree: TreeNode | null | undefined): Pass[] {
  if (!tree) return [];
  const pass = (visit: Visit, child: boolean): Pass => ({ key: tree.key, label: tree.label ?? tree.key, visit, child });
  return [pass(1, true), ...tour(tree.left), pass(2, !!tree.left), ...tour(tree.right), pass(3, !!tree.right)];
}
// What has been written down after the first `count` passes.
export const recorded = (passes: readonly Pass[], count: number, order: Order) => passes.slice(0, count).filter(pass => pass.visit === RECORDS[order]);

// bst: keys are numbers written as text.
export const MIXED = [50, 30, 70, 20, 40, 60, 80];
export const ASCENDING = [...MIXED].sort((a, b) => a - b);
export const TARGETS = [80, 30, 65];

export interface Compared { key: number; go: 'left' | 'right' | 'found' }
// The keys compared with x on the way down, and where each sends it.
export function searchPath(tree: TreeNode | null, x: number): Compared[] {
  const path: Compared[] = [];
  let at: TreeNode | null | undefined = tree;
  while (at) {
    const key: number = Number(at.key), go: Compared['go'] = x === key ? 'found' : x < key ? 'left' : 'right';
    path.push({ key, go });
    at = go === 'found' ? null : at[go];
  }
  return path;
}
export function insert(tree: TreeNode | null | undefined, x: number): TreeNode {
  if (!tree) return node(String(x));
  return x < Number(tree.key) ? { ...tree, left: insert(tree.left, x) } : { ...tree, right: insert(tree.right, x) };
}
export const build = (keys: readonly number[]) => keys.reduce<TreeNode | null>(insert, null);
// The height: how many edges down the deepest node is (-1 for no tree).
export const height = (tree: TreeNode | null | undefined): number => tree ? 1 + Math.max(height(tree.left), height(tree.right)) : -1;
