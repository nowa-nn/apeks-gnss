export type CategoryTreeNode = {
  id: string
  name: string
  handle: string
  is_active?: boolean
  rank?: number | null
  parent_category_id?: string | null
}

export type FlattenedCategory<T extends CategoryTreeNode> = {
  category: T
  depth: number
  childrenCount: number
  parentName?: string
}

/** Flattens categories into pre-order tree sequence for hierarchical rendering and selects. */
export function flattenCategoryTree<T extends CategoryTreeNode>(categories: T[]): FlattenedCategory<T>[] {
  const byId = new Map<string, T>()
  for (const cat of categories) {
    byId.set(cat.id, cat)
  }

  const childrenMap = new Map<string, T[]>()
  for (const cat of categories) {
    const pid = cat.parent_category_id && byId.has(cat.parent_category_id) ? cat.parent_category_id : "__root__"
    const list = childrenMap.get(pid) || []
    list.push(cat)
    childrenMap.set(pid, list)
  }

  for (const list of childrenMap.values()) {
    list.sort(
      (a, b) =>
        (a.rank ?? 999) - (b.rank ?? 999) ||
        String(a.name || "").localeCompare(String(b.name || ""), "ru")
    )
  }

  const result: FlattenedCategory<T>[] = []
  const visited = new Set<string>()

  const walk = (parentId: string, depth: number, parentName?: string) => {
    const list = childrenMap.get(parentId) || []
    for (const cat of list) {
      if (visited.has(cat.id)) continue
      visited.add(cat.id)
      const directChildren = childrenMap.get(cat.id) || []
      result.push({
        category: cat,
        depth,
        childrenCount: directChildren.length,
        parentName,
      })
      walk(cat.id, depth + 1, cat.name)
    }
  }

  walk("__root__", 0)
  return result
}

/** Returns IDs of category and all descendants so a category cannot be placed inside itself. */
export function getDescendantCategoryIds<T extends CategoryTreeNode>(
  categories: T[],
  rootId: string
): Set<string> {
  const blocked = new Set<string>([rootId])
  let changed = true
  while (changed) {
    changed = false
    for (const cat of categories) {
      if (cat.parent_category_id && blocked.has(cat.parent_category_id) && !blocked.has(cat.id)) {
        blocked.add(cat.id)
        changed = true
      }
    }
  }
  return blocked
}
