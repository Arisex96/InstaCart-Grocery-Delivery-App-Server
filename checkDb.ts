import prisma from "./src/config/prisma.js";
import fs from "fs";

async function main() {
  const users = await prisma.user.findMany();
  const deliveryPartners = await prisma.deliveryPartner.findMany();
  const data = {
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      isAdmin: u.isAdmin,
    })),
    deliveryPartners: deliveryPartners.map((d) => ({
      id: d.id,
      name: d.name,
      email: d.email,
      phone: d.phone,
      isActive: d.isActive,
    })),
  };
  fs.writeFileSync("db_output.json", JSON.stringify(data, null, 2));
  console.log("Wrote db_output.json");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
