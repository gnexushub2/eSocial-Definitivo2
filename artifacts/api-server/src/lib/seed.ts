import bcrypt from "bcryptjs";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export async function seedAdminUser() {
  const existing = await db.select().from(usersTable).where(eq(usersTable.username, "GFO"));
  if (existing.length > 0) return;

  const hashed = await bcrypt.hash("@eSocial@", 10);
  await db.insert(usersTable).values({
    username: "GFO",
    password: hashed,
    name: "Administrador",
    role: "admin",
    active: true,
  });
}
