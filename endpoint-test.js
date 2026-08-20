import { PrismaClient } from "@prisma/client";

const API_URL = "http://localhost:4000/api";
const prisma = new PrismaClient();

const getAuthToken = async (name, email, password, isDelivery = false) => {
  const url = isDelivery
    ? `${API_URL}/delivery/login`
    : `${API_URL}/auth/register`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, phone: "1234567890" }),
    });
    const data = await res.json();
    if (!res.ok) {
      if (!isDelivery && data.message?.toLowerCase().includes("exist")) {
        // Try login instead
        const loginRes = await fetch(`${API_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const loginData = await loginRes.json();
        if (!loginRes.ok) throw new Error(loginData.message || "Login failed");
        return loginData;
      }
      throw new Error(
        data.message || `Request failed with status ${res.status}`,
      );
    }
    return data;
  } catch (err) {
    throw err;
  }
};

const runSmokeTest = async () => {
  try {
    console.log("==================================================");
    console.log("=== GROCERY APP INTEGRATION SMOKE TEST ===");
    console.log("==================================================");

    // 0. Database cleanup to ensure clean state
    console.log("[0] Cleaning up existing test admin/rider/orders from DB...");
    try {
      await prisma.user.deleteMany({
        where: { email: "admin@gmail.com" },
      });
      console.log("- Deleted existing admin user (admin@gmail.com) if any.");
    } catch (e) {
      console.log("- No admin cleanup needed:", e.message);
    }

    // 1. Get Admin Token
    console.log("\n[1] Authenticating Admin user (admin@gmail.com)...");
    const adminData = await getAuthToken(
      "Admin User",
      "admin@gmail.com",
      "admin123",
    );
    const adminToken = adminData.token;
    console.log("Admin token obtained:", adminToken ? "YES" : "NO");
    const adminHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    };

    // 2. Register Delivery Partner
    const partnerEmail = `rider_${Date.now()}@example.com`;
    const partnerPhone = `9900${Math.floor(100000 + Math.random() * 900000)}`;
    console.log(
      `\n[2] Creating new Delivery Partner via Admin API: ${partnerEmail}...`,
    );
    const partnerCreateRes = await fetch(`${API_URL}/admin/delivery-partners`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        name: "Test Rider",
        email: partnerEmail,
        password: "riderpassword",
        phone: partnerPhone,
        vehicleType: "bike",
      }),
    });
    const partnerCreateData = await partnerCreateRes.json();
    if (!partnerCreateRes.ok) {
      throw new Error(partnerCreateData.message || "Failed to create partner");
    }
    const partnerId = partnerCreateData.id;
    console.log("Delivery Partner created! ID:", partnerId);

    // 3. Login Delivery Partner
    console.log("\n[3] Authenticating Delivery Partner...");
    const partnerLoginRes = await fetch(`${API_URL}/delivery/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: partnerEmail,
        password: "riderpassword",
      }),
    });
    const partnerLoginData = await partnerLoginRes.json();
    if (!partnerLoginRes.ok) {
      throw new Error(partnerLoginData.message || "Partner login failed");
    }
    const partnerToken = partnerLoginData.token;
    console.log(
      "Delivery Partner token obtained:",
      partnerToken ? "YES" : "NO",
    );
    const partnerHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${partnerToken}`,
    };

    // 4. Authenticate Customer
    const customerEmail = `customer_${Date.now()}@example.com`;
    console.log(`\n[4] Registering User/Customer: ${customerEmail}...`);
    const customerData = await getAuthToken(
      "Customer User",
      customerEmail,
      "customer123",
    );
    const customerToken = customerData.token;
    console.log("Customer token obtained:", customerToken ? "YES" : "NO");
    const customerHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${customerToken}`,
    };

    // 5. Add Address for Customer
    console.log("\n[5] Adding Address to Customer account...");
    const addrCreatePost = await fetch(`${API_URL}/addresses`, {
      method: "POST",
      headers: customerHeaders,
      body: JSON.stringify({
        label: "Home Address",
        address: "1600 Amphitheatre Parkway",
        city: "Mountain View",
        state: "CA",
        zip: "94043",
        isDefault: true,
        lat: 37.422,
        lng: -122.0841,
      }),
    });
    const addrCreateData = await addrCreatePost.json();
    if (!addrCreatePost.ok) {
      throw new Error(addrCreateData.message || "Failed to add address");
    }
    const customerAddress = addrCreateData.addresses[0];
    console.log(
      "Address added! ID:",
      customerAddress.id || customerAddress._id,
    );

    // 6. Get Products Catalog
    console.log("\n[6] Fetching product list...");
    const prodGetRes = await fetch(`${API_URL}/products`);
    const prodData = await prodGetRes.json();
    if (!prodGetRes.ok) {
      throw new Error(prodData.message || "Failed to fetch products");
    }
    const products = prodData.products;
    if (!products || products.length === 0) {
      throw new Error("No products in the database! Run db seed first.");
    }
    const targetProduct = products[0];
    console.log(
      `Selecting product: ${targetProduct.name} - Price: ${targetProduct.price}, Stock: ${targetProduct.stock}`,
    );

    // 7. Place Order
    console.log("\n[7] Placing customer order...");
    const orderCreatePost = await fetch(`${API_URL}/orders`, {
      method: "POST",
      headers: customerHeaders,
      body: JSON.stringify({
        items: [
          {
            product: targetProduct.id,
            quantity: 3,
          },
        ],
        shippingAddress: customerAddress,
        PaymentMethod: "COD",
      }),
    });
    const orderCreateData = await orderCreatePost.json();
    if (!orderCreatePost.ok) {
      throw new Error(orderCreateData.message || "Failed to place order");
    }
    const order = orderCreateData.order;
    console.log("Order placed! Status:", order.status);
    console.log("Subtotal:", order.subtotal);
    console.log("Delivery Fee:", order.deliveryFee);
    console.log("Tax:", order.tax);
    console.log("Total:", order.total);
    console.log("Initial History Entry:", JSON.stringify(order.statusHistory));

    // Verifications:
    if (order.statusHistory[0].status !== "Placed") {
      throw new Error(
        `Invalid first status history entry: expected Placed, got ${order.statusHistory[0].status}`,
      );
    }
    if (order.paymentmethod !== "COD") {
      throw new Error(
        `paymentmethod mismatch! expected: COD, got: ${order.paymentmethod}`,
      );
    }

    // 8. Assign Order to Delivery Partner (Admin)
    console.log(
      `\n[8] Assigning Order ${order.id} to Delivery Partner ${partnerId}...`,
    );
    const assignPut = await fetch(
      `${API_URL}/admin/orders/${order.id}/assign-partner`,
      {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({ partnerId }),
      },
    );
    const assignData = await assignPut.json();
    if (!assignPut.ok) {
      throw new Error(assignData.message || "Failed to assign order");
    }
    const assignedOrder = assignData.order;
    const otp = assignedOrder.deliveryOtp;
    console.log("Order assigned successfully! OTP assigned:", otp);
    console.log("Status after assignment:", assignedOrder.status);
    console.log(
      "Rider details verified:",
      assignedOrder.deliveryPartner ? "YES" : "NO",
    );

    if (assignedOrder.status !== "Assigned") {
      throw new Error(
        `Expected order status Assigned, got ${assignedOrder.status}`,
      );
    }
    if (!otp || otp.length !== 6) {
      throw new Error(`Expected 6-digit OTP, got: ${otp}`);
    }

    // 9. Fetch Assigned Orders for Rider
    console.log("\n[9] Fetching deliveries for rider...");
    const deliveryGet = await fetch(`${API_URL}/delivery/my-deliveries`, {
      headers: partnerHeaders,
    });
    const deliveryGetData = await deliveryGet.json();
    if (!deliveryGet.ok) {
      throw new Error(deliveryGetData.message || "Failed to fetch deliveries");
    }
    const riderDeliveries = deliveryGetData.orders;
    console.log(`Rider has ${riderDeliveries.length} orders assigned.`);
    const activeDelivery = riderDeliveries.find((d) => d.id === order.id);
    if (!activeDelivery) {
      throw new Error(
        "Rider does not see the assigned order in deliveries list!",
      );
    }
    console.log("Rider verified the assigned order ID matches.");

    // 10. Complete Delivery (Rider) with OTP
    console.log(`\n[10] Completing delivery with OTP: ${otp}...`);
    const completePut = await fetch(
      `${API_URL}/delivery/my-deliveries/${order.id}/complete`,
      {
        method: "PUT",
        headers: partnerHeaders,
        body: JSON.stringify({ otp }),
      },
    );
    const completeData = await completePut.json();
    if (!completePut.ok) {
      throw new Error(completeData.message || "Failed to complete delivery");
    }
    console.log("Delivery marked complete!");

    // 11. Fetch final order details as Customer
    console.log("\n[11] Customer checking completed order state...");
    const customerOrderGet = await fetch(`${API_URL}/orders/${order.id}`, {
      headers: customerHeaders,
    });
    const finalOrder = await customerOrderGet.json();
    if (!customerOrderGet.ok) {
      throw new Error(finalOrder.message || "Failed to fetch final order");
    }
    console.log("Final Order Status:", finalOrder.status);
    console.log(
      "Final Order History:",
      JSON.stringify(finalOrder.statusHistory, null, 2),
    );

    if (finalOrder.status !== "Delivered") {
      throw new Error(
        `Expected status to be Delivered, got ${finalOrder.status}`,
      );
    }
    const lastHistory =
      finalOrder.statusHistory[finalOrder.statusHistory.length - 1];
    if (lastHistory.status !== "Delivered") {
      throw new Error(
        `Expected last history item status to be Delivered, got ${lastHistory.status}`,
      );
    }
    if (!lastHistory.timestamp) {
      throw new Error("Last history item is missing 'timestamp'!");
    }

    console.log("\n==================================================");
    console.log("🎉 SUCCESS: ALL CONTRACTS AND ALGORITHMS VERIFIED 🎉");
    console.log("==================================================");
    await prisma.$disconnect();
    process.exit(0);
  } catch (err) {
    console.error("\n❌ TEST FAILED:", err);
    await prisma.$disconnect();
    process.exit(1);
  }
};

runSmokeTest();
