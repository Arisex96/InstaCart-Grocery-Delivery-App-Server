import { Inngest } from "inngest";
import prisma from "../config/prisma.js";
import sendEmail from "../config/nodemail.js";
import { cron } from "inngest";

const LOW_STOCK_THRESHOLD = 20;

// Create a client to send and receive events
export const inngest = new Inngest({ id: "grocery-delivery-app2" });

const helloWorld = inngest.createFunction(
  { id: "hello-world", triggers: [{ event: "test/hello.world" }] },
  async ({ event, step }) => {
    await step.sleep("wait-a-moment", "1s");
    return { message: `Hello ${event.data.email}!` };
  },
);

//low stock email alert send to admin

const checkLowStock = inngest.createFunction(
  {
    id: "check-low-stock",
    name: "Low Stock Alert",
    triggers: [{ event: "inventory/stock.updated" }],
  },
  async ({ event, step }) => {
    const { productId } = event.data;

    const fetchProduct = async () => {
      const product = await prisma.product.findUnique({
        where: { id: productId },
      });
      return product;
    };

    const product = await step.run("fetch-product", fetchProduct);

    if (
      !product ||
      product.stock === null ||
      product.stock >= LOW_STOCK_THRESHOLD
    ) {
      return {
        skipped: true,
        stock: product?.stock,
        reason: "Product not found or stock is not low",
      };
    }

    const sendLowStockEmail = async () => {
      const adminEmailsEnv =
        process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL;
      const adminEmails = adminEmailsEnv
        ?.split(",")
        .map((email) => email.trim());

      if (!adminEmails || adminEmails.length === 0) {
        return {
          skipped: true,
          reason: "Admin email not found",
        };
      }

      await sendEmail({
        to: adminEmails.join(","),
        subject: `Low Stock Alert for ${product.name}`,
        text: `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 40px 10px;">
  <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width: 500px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <!-- Header -->
    <tr>
      <td style="background-color: #ef4444; padding: 24px; text-align: center;">
        <span style="color: #ffffff; font-weight: 700; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; display: block; margin-bottom: 6px;">Inventory Systems Alert</span>
        <h2 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700;">Low Stock Warning</h2>
      </td>
    </tr>
    
    <!-- Content Body -->
    <tr>
      <td style="padding: 32px 24px;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <!-- Image (left side) -->
            ${
              product.image
                ? `
            <td width="72" style="vertical-align: top; padding-right: 16px;">
              <img src="${product.image}" alt="${product.name}" width="72" height="72" style="border-radius: 8px; object-fit: cover; border: 1px solid #e2e8f0; display: block;" />
            </td>
            `
                : ""
            }
            
            <!-- Details (right side) -->
            <td style="vertical-align: middle;">
              <h3 style="margin: 0 0 6px 0; font-size: 18px; font-weight: 600; color: #0f172a;">${product.name}</h3>
              <span style="font-size: 12px; color: #64748b; background-color: #f1f5f9; padding: 2px 8px; border-radius: 4px; display: inline-block; text-transform: capitalize;">${product.category.replace("-", " ")}</span>
              <span style="font-size: 12px; color: #64748b; margin-left: 6px;">• ${product.unit}</span>
            </td>
          </tr>
        </table>
        
        <!-- Status Box -->
        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top: 24px; background-color: #fef2f2; border: 1px solid #fee2e2; border-radius: 8px;">
          <tr>
            <td style="padding: 16px; text-align: center;">
              <div style="font-size: 11px; font-weight: 700; color: #b91c1c; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Units Left</div>
              <div style="font-size: 32px; font-weight: 800; color: #991b1b; line-height: 1;">${product.stock}</div>
              <div style="font-size: 12px; color: #f87171; margin-top: 4px;">Threshold: 20 units</div>
            </td>
          </tr>
        </table>

        <!-- Call to Action -->
        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top: 28px;">
          <tr>
            <td style="text-align: center;">
              <a href="${process.env.CLIENT_URL || "http://localhost:5173"}/admin/products" style="background-color: #0f172a; color: #ffffff; padding: 12px 32px; border-radius: 6px; text-decoration: none; font-size: 13px; font-weight: 600; display: inline-block;">
                Manage Inventory
              </a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</div>`,
      });
    };

    await step.run("send-low-stock-email", sendLowStockEmail);

    return {
      alerted: true,
      stock: product.stock,
      product: product.name,
    };
  },
);

//Monthly Offers Email (1st of every Month - payday)

const sendMonthlyOffers = inngest.createFunction(
  {
    id: "send-monthly-offers",
    name: "Send Monthly Offers",
    triggers: [cron("0 10 1 * *")],
  },
  async ({ event, step }) => {
    const { deals, users } = await step.run(
      "fetch-deals-and-users",
      async () => {
        const products = await prisma.product.findMany({
          where: { stock: { gt: 0 } },
          orderBy: { createdAt: "desc" },
          take: 10,
        });

        const allUsers = await prisma.user.findMany({
          select: { name: true, email: true },
        });

        return { deals: products, users: allUsers };
      },
    );

    if (!deals || deals.length === 0 || !users || users.length === 0) {
      return {
        skipped: true,
        reason: "No deals or users found",
      };
    }

    //send email in batches

    const batchSize = 10;
    let sentCount = 0;

    for (let i = 0; i < users.length; i = i + batchSize) {
      const batchUsers = users.slice(i, i + batchSize);

      await step.run(`send-batch-${i / batchSize + 1}`, async () => {
        for (const u of batchUsers) {
          await sendEmail({
            to: u.email,
            subject: "Monthly Offers",
            text: `
          <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: auto; border: 1px solid #e5e7eb; border-radius: 16px; overflow: hidden;">
                
                <div style="background: linear-gradient(135deg, #f97316, #fb923c); padding: 24px 28px;">
                    <h2 style="color: #fff; margin: 0; font-size: 20px;">Fresh Picks Just For You!</h2>
                    <p style="color: rgba(255,255,255,0.85); margin: 6px 0 0; font-size: 13px;">
                        Exclusive offers to kick off your month right
                    </p>
                </div>

                <div style="padding: 28px;">
                    <p style="margin: 0 0 20px; font-size: 15px; color: #374151;">
                        Hi <strong>${u.name}</strong>, check out this month's top picks!
                    </p>

                    <table width="100%" cellpadding="0" cellspacing="0">
                        ${deals
                          .reduce((rows: any, _, i: number) => {
                            if (i % 3 === 0) {
                              rows.push(deals.slice(i, i + 3));
                            }
                            return rows;
                          }, [])
                          .map(
                            (row: any) => `
                                <tr>
                                    ${row
                                      .map(
                                        (p: any) => `
                                            <td style="width: 33%; padding: 8px; vertical-align: top;">
                                                <div style="border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; text-align: center;">
                                                    ${p.image ? `<img src="${p.image}" alt="${p.name}" style="width: 100%; height: 100px; object-fit: cover;" />` : ""}
                                                    <div style="padding: 10px;">
                                                        <p style="margin: 0; font-size: 13px; font-weight: 600; color: #111827;">
                                                            ${p.name}
                                                        </p>
                                                        <p style="margin: 4px 0 0; font-size: 15px; font-weight: 700; color: #16a34a;">
                                                            $${p.price.toFixed(2)}
                                                            ${p.originalPrice > p.price ? `<span style="font-size: 11px; color: #9ca3af; text-decoration: line-through; margin-left: 4px;">$${p.originalPrice.toFixed(2)}</span>` : ""}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>`,
                                      )
                                      .join("")}
                                </tr>`,
                          )
                          .join("")}
                    </table>

                    <div style="text-align: center; margin-top: 24px;">
                        <a href="${process.env.CLIENT_URL || "http://localhost:5173"}/products"
                           style="display: inline-block; background: #16a34a; color: #fff; padding: 12px 32px; border-radius: 12px; text-decoration: none; font-weight: 600; font-size: 14px;">
                           Shop All Deals →
                        </a>
                    </div>
                </div>
            </div>
          `,
          });
        }
      });
      sentCount += batchUsers.length;
    }

    return {
      sentCount,
      totalUsers: users.length,
    };
  },
);

//Auto Assign Rider after 5 minutes
const autoAssignRider = inngest.createFunction(
  {
    id: "auto-assign-rider",
    name: "Auto Assign Rider",
    triggers: [
      {
        event: "order/placed",
      },
    ],
  },
  async ({ event, step }) => {
    const { orderId } = event.data;

    await step.sleep("wait-1-minute", "1m");

    const result = await step.run("assign-rider", async () => {
      const order = await prisma.order.findUnique({
        where: { id: orderId },
      });

      if (!order) {
        return { skipped: true, reason: "Order not found" };
      }

      if (order.deliveryPartnerId) {
        return { skipped: true, reason: "Order already assigned" };
      }

      if (["Cancelled", "Delivered"].includes(order.status)) {
        return { skipped: true, reason: `Order is ${order.status}` };
      }

      //Find an active rider

      const busyOrders = await prisma.order.findMany({
        where: {
          status: {
            in: ["Packed", "Assigned", "Out for Delivery"],
          },
          deliveryPartnerId: {
            not: null,
          },
        },
        select: {
          deliveryPartnerId: true,
        },
      });

      const busyRiderIds = [
        ...new Set(busyOrders.map((o) => o.deliveryPartnerId)),
      ].filter(Boolean);

      const availableRider = await prisma.deliveryPartner.findFirst({
        where: {
          isActive: true,
          id: {
            notIn: busyRiderIds as string[],
          },
        },
      });

      if (!availableRider) {
        return { skipped: true, reason: "No active riders available" };
      }

      //get otp
      const otp = Math.floor(100000 + Math.random() * 900000).toString();

      //Assign rider
      const history = Array.isArray(order.statusHistory)
        ? [...order.statusHistory]
        : [];
      history.push({
        status: "Assigned",
        timestamp: new Date().toISOString(),
        note: `Order assigned to ${availableRider.name}`,
      });

      await prisma.order.update({
        where: { id: orderId },
        data: {
          deliveryPartnerId: availableRider.id,
          deliveryOtp: otp,
          status: "Assigned",
          statusHistory: history,
        },
      });

      return {
        assigned: true,
        riderId: availableRider.id,
        riderName: availableRider.name,
        orderId: order.id,
      };
    });

    return {
      result,
    };
  },
);

// Add the function to the exported array:
export const functions = [
  helloWorld,
  checkLowStock,
  sendMonthlyOffers,
  autoAssignRider,
];
