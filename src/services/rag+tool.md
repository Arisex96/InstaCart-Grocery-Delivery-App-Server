
# AI Grocery Assistant — Tool / Function List

## 1. Natural-Language Product Search

### `search_products`

Search products using natural-language-derived filters.

**Inputs:**

* `query`
* `category`
* `maxPrice`
* `minPrice`
* `isOrganic`
* `minRating`
* `inStock`

**Example:**

> "Show me organic snacks under ₹300."

---

### `get_product`

Get complete information about a specific product.

**Inputs:**

* `productId`

**Returns:**

* name
* description
* price
* originalPrice
* category
* unit
* stock
* rating
* isOrganic

---

### `check_product_stock`

Check current stock.

**Inputs:**

* `productId`

---

## 2. Product Comparison & Recommendation

### `compare_products`

Retrieve information for multiple products so the LLM can compare them.

**Inputs:**

* `productIds[]`

**Example:**

> "Which is better, these two milk products?"

---

### `find_similar_products`

Find alternatives based on a product.

**Inputs:**

* `productId`
* optional `maxPrice`
* optional `category`

**Example:**

> "This is out of stock. Find me something similar."

---

### `get_top_rated_products`

Find highly rated products in a category.

**Inputs:**

* `category`
* `limit`

---

## 3. Order Assistant

### `get_user_orders`

Retrieve the user's orders.

**Inputs:**

* `userId`
* optional `limit`
* optional `status`

**Example:**

> "Show me my last 5 orders."

---

### `get_order`

Get complete information about one order.

**Inputs:**

* `orderId`

---

### `get_order_status`

Get the current status of an order.

**Inputs:**

* `orderId`

**Example:**

> "Where is my order?"

---

### `get_order_history`

Get status history for an order.

**Inputs:**

* `orderId`

**Useful for:**

> "When was my order dispatched?"

---

## 4. Personalized "Buy My Usual Groceries"

### `get_frequently_purchased_products`

Analyze the user's previous orders and find commonly purchased products.

**Inputs:**

* `userId`
* optional `limit`

**Example:**

> "What groceries do I usually buy?"

---

### `get_last_purchased_products`

Get products from the user's most recent orders.

**Inputs:**

* `userId`
* optional `limit`

---

### `check_products_availability`

Check whether a list of products is currently available.

**Inputs:**

* `productIds[]`

**Useful for:**

> "Buy my usual groceries."

The agent can check whether everything is still in stock.

---

## 5. Meal → Grocery List → Products

### `search_products_for_ingredient`

Find products corresponding to an ingredient.

**Inputs:**

* `ingredient`
* optional `maxPrice`
* optional `category`

**Example:**

> "Find pasta suitable for making spaghetti."

---

### `find_missing_ingredients`

Optional backend tool that compares required ingredients with available/selected products.

**Inputs:**

* `ingredientList[]`

---

### `build_grocery_list`

Create a structured grocery list from selected products.

**Inputs:**

* `items[]`

This can be useful if your application has a grocery-list feature.

---

## 6. RAG Policy Assistant

Your RAG system doesn't necessarily need to be exposed as a normal database API.

You can expose retrieval as a tool:

### `search_knowledge_base`

**Inputs:**

* `query`

**Example:**

> "What is the cancellation policy?"

The tool searches:

```text
return-policy
cancellation-policy
delivery-policy
terms-and-conditions
FAQ
```

The retrieved chunks are given to the LLM.

---

### Example: RAG + Tool Calling

User:

> "Can I cancel my order? It's already out for delivery."

Agent:

```text
search_knowledge_base(
    "order cancellation policy"
)

+

get_order_status(
    orderId
)
```

Then the LLM combines both results.

---

# 7. Budget-Aware Shopping Agent ⭐⭐⭐

This is where you can make the chatbot genuinely agentic.

### `search_products`

Already covered above.

The agent uses this to find candidate products.

---

### `get_product_price`

**Inputs:**

* `productId`

Returns the current price from your database.

---

### `check_product_stock`

Already covered.

The agent needs this before recommending products.

---

### `calculate_cart_total`

**Inputs:**

* `items[]`

Your backend should perform the actual calculation.

```text
subtotal
+ deliveryFee
+ tax
- discounts
= total
```

Don't let the LLM be responsible for the final monetary calculation.

---

### `get_delivery_fee`

**Inputs:**

* `addressId`
* optional `subtotal`

Useful when the budget includes delivery.

---

### `get_applicable_discounts`

**Inputs:**

* `userId`
* `items[]`

Returns available discounts/promotions.

---

### `find_budget_alternatives`

**Inputs:**

* `productIds[]`
* `maxBudget`

The backend can help find cheaper alternatives.

The LLM can also perform this reasoning itself by repeatedly calling `search_products`.

---

# 8. Cart Tools

You haven't shown a `Cart` model in your Prisma schema, but if you add one, I'd expose:

### `get_cart`

```text
get_cart(userId)
```

### `add_to_cart`

```text
add_to_cart(
    userId,
    productId,
    quantity
)
```

### `remove_from_cart`

```text
remove_from_cart(
    userId,
    productId
)
```

### `update_cart_quantity`

```text
update_cart_quantity(
    userId,
    productId,
    quantity
)
```

### `clear_cart`

```text
clear_cart(userId)
```

For **write operations**, consider requiring user confirmation.

---

# 9. Delivery Tools

Based on your `Order` and `DeliveryPartner` models:

### `get_delivery_info`

```text
get_delivery_info(orderId)
```

Can return:

```text
status
deliveryPartner
vehicleType
liveLocation
```

---

### `get_delivery_eta`

```text
get_delivery_eta(orderId)
```

Returns estimated delivery time.

---

# Recommended Final Tool Set

Don't expose every possible function to the LLM on day one.

I'd start with these **10**:

```text
PRODUCTS
1. search_products()
2. get_product()
3. check_product_stock()

ORDERS
4. get_user_orders()
5. get_order_status()

PERSONALIZATION
6. get_frequently_purchased_products()

RAG
7. search_knowledge_base()

CART
8. get_cart()
9. add_to_cart()

BUDGET
10. calculate_cart_total()
```

Then gradually add:

```text
11. compare_products()
12. find_similar_products()
13. get_order()
14. get_order_history()
15. get_last_purchased_products()
16. get_delivery_info()
17. get_delivery_eta()
18. get_delivery_fee()
19. get_applicable_discounts()
20. remove_from_cart()
21. update_cart_quantity()
```

## How the final architecture could look

```text
                         USER
                           ↓
                     ┌───────────┐
                     │    LLM    │
                     └─────┬─────┘
                           │
              ┌────────────┼────────────┐
              ↓            ↓            ↓
            RAG          TOOLS        Normal
              ↓            ↓          LLM reasoning
        Policies/FAQ       │
                           ↓
                    ┌──────────────┐
                    │ Your Backend │
                    └──────┬───────┘
                           ↓
                       PostgreSQL
                           ↓
                         Prisma
```

And eventually your **Budget Shopping Agent** could perform:

```text
"I need groceries for 5 people.
Keep everything under ₹1,000."

        ↓

search_products()
        ↓

check_product_stock()
        ↓

get_product()
        ↓

calculate_cart_total()
        ↓

Budget exceeded?
        ↓ YES
search_products() again
        ↓
Cheaper alternatives
        ↓
calculate_cart_total()
        ↓
Under ₹1,000
        ↓
Ask user for confirmation
        ↓
add_to_cart()
```

That's a very good project because you're demonstrating **LLM reasoning + function calling + real database interaction + RAG + agentic behavior**, rather than just putting a chatbot on top of your application.
