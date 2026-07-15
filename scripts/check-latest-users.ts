import { config } from "dotenv"
import { PrismaClient } from "../src/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

config({ path: ".env.local" })

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.MIGRATE_URL }),
})

prisma.user
  .findMany({ where: { supabaseId: { not: null } }, orderBy: { updatedAt: "desc" }, take: 5 })
  .then((rows) => {
    console.log(JSON.stringify(rows, null, 2))
  })
  .finally(() => prisma.$disconnect())
