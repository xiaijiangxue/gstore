import { getDb } from "../db";

export interface Tag {
  id: number;
  name: string;
  color: string;
  created_at: string;
}

export interface TagWithCount extends Tag {
  count: number;
}

export async function getAllTags(): Promise<TagWithCount[]> {
  const db = await getDb();
  return db.select<TagWithCount[]>(
    `SELECT t.*, COUNT(ft.tag_id) as count
     FROM tags t
     LEFT JOIN favorite_tags ft ON ft.tag_id = t.id
     GROUP BY t.id
     ORDER BY count DESC`
  );
}

export async function createTag(name: string, color?: string): Promise<Tag> {
  if (!name || !name.trim()) throw new Error("Tag name cannot be empty");
  const db = await getDb();
  try {
    const rows = await db.select<Tag[]>(
      `INSERT INTO tags (name, color) VALUES ($1, $2) RETURNING *`,
      [name.trim(), color ?? "#3B82F6"]
    );
    return rows[0];
  } catch (err: any) {
    throw new Error(`Failed to create tag: ${err.message}`);
  }
}

export async function updateTag(id: number, updates: { name?: string; color?: string }): Promise<void> {
  const name = updates.name;
  if (name !== undefined && (!name || !name.trim())) throw new Error("Tag name cannot be empty");
  const db = await getDb();
  const sets: string[] = [];
  const params: any[] = [];
  if (name !== undefined) {
    sets.push("name = $1");
    params.push(name.trim());
  }
  if (updates.color !== undefined) {
    sets.push(sets.length > 0 ? "color = $2" : "color = $1");
    params.push(updates.color);
  }
  if (sets.length === 0) return;
  const paramIdx = (i: number) => (i + 1) % 10 === 0 ? `$${i + 1}` : `$${i + 1}`;
  const sql = `UPDATE tags SET ${sets.join(", ")} WHERE id = $${params.length + 1}`;
  params.push(id);
  try {
    await db.execute(sql, params);
  } catch (err: any) {
    throw new Error(`Failed to update tag: ${err.message}`);
  }
}

export async function deleteTag(id: number): Promise<void> {
  const db = await getDb();
  try {
    await db.execute("DELETE FROM favorite_tags WHERE tag_id = $1", [id]);
    await db.execute("DELETE FROM tags WHERE id = $1", [id]);
  } catch (err: any) {
    throw new Error(`Failed to delete tag: ${err.message}`);
  }
}

export async function mergeTag(sourceId: number, targetId: number): Promise<void> {
  if (sourceId === targetId) return;
  const db = await getDb();
  try {
    await db.execute(
      `INSERT OR IGNORE INTO favorite_tags (favorite_id, tag_id)
       SELECT favorite_id, $2 FROM favorite_tags WHERE tag_id = $1`,
      [sourceId, targetId]
    );
    await db.execute("DELETE FROM favorite_tags WHERE tag_id = $1", [sourceId]);
    await db.execute("DELETE FROM tags WHERE id = $1", [sourceId]);
  } catch (err: any) {
    throw new Error(`Failed to merge tag: ${err.message}`);
  }
}

export async function getTagsForFavorite(favoriteId: number): Promise<Tag[]> {
  const db = await getDb();
  return db.select<Tag[]>(
    `SELECT t.* FROM tags t
     JOIN favorite_tags ft ON ft.tag_id = t.id
     WHERE ft.favorite_id = $1`,
    [favoriteId]
  );
}

export async function setTagsForFavorite(favoriteId: number, tagIds: number[]): Promise<void> {
  const db = await getDb();
  try {
    await db.execute("DELETE FROM favorite_tags WHERE favorite_id = $1", [favoriteId]);
    for (const tagId of tagIds) {
      await db.execute(
        "INSERT INTO favorite_tags (favorite_id, tag_id) VALUES ($1, $2)",
        [favoriteId, tagId]
      );
    }
  } catch (err: any) {
    throw new Error(`Failed to set tags for favorite: ${err.message}`);
  }
}

export async function batchSetTagsForFavorite(favoriteIds: number[], tagIds: number[]): Promise<void> {
  const db = await getDb();
  try {
    const favPlaceholders = favoriteIds.map((_, i) => `$${i + 1}`).join(",");
    await db.execute(
      `DELETE FROM favorite_tags WHERE favorite_id IN (${favPlaceholders})`,
      favoriteIds.map((id) => id)
    );
    for (const favId of favoriteIds) {
      for (const tagId of tagIds) {
        await db.execute(
          "INSERT OR IGNORE INTO favorite_tags (favorite_id, tag_id) VALUES ($1, $2)",
          [favId, tagId]
        );
      }
    }
  } catch (err: any) {
    throw new Error(`Failed to batch set tags: ${err.message}`);
  }
}

export interface FavoriteTagMapping {
  favorite_id: number;
  tag_id: number;
  name: string;
  color: string;
}

export async function getAllFavoriteTagMappings(): Promise<FavoriteTagMapping[]> {
  const db = await getDb();
  return db.select<FavoriteTagMapping[]>(
    `SELECT ft.favorite_id, ft.tag_id, t.name, t.color
     FROM favorite_tags ft
     JOIN tags t ON t.id = ft.tag_id`
  );
}
