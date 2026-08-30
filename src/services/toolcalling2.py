import requests
import os

from dotenv import load_dotenv

from langchain_mistralai import ChatMistralAI
from langchain_core.tools import tool
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

load_dotenv()

mistral_key = os.getenv("MISTRAL_API_KEY")

ROOT_API = "https://localhost:4000/api/ai"


# -----------------------------
# 1. CREATE MODEL
# -----------------------------

model = ChatMistralAI(
    model="mistral-small-latest",
    api_key=mistral_key
)


# -----------------------------
# 2. CREATE TOOLS
# -----------------------------

@tool
def calculate_total(order_id: str):
    """Calculate the total amount of an order."""

    response = requests.post(
        f"{ROOT_API}/calculate-total",
        json={
            "order_id": order_id
        }
    )

    response.raise_for_status()

    return response.json()


@tool
def check_availability(product_ids: list[str]):
    """Check whether the given products are available."""

    response = requests.post(
        f"{ROOT_API}/check-availability",
        json={
            "product_ids": product_ids
        }
    )

    response.raise_for_status()

    return response.json()


@tool
def find_alternatives(
    product_ids: list[str],
    max_budget: float
):
    """Find alternative products within the maximum budget."""

    response = requests.post(
        f"{ROOT_API}/find-alternatives",
        json={
            "product_ids": product_ids,
            "max_budget": max_budget
        }
    )

    response.raise_for_status()

    return response.json()


@tool
def get_delivery_fee(subtotal: float):
    """Calculate the delivery fee for an order subtotal."""

    response = requests.get(
        f"{ROOT_API}/delivery-fee",
        params={
            "subtotal": subtotal
        }
    )

    response.raise_for_status()

    return response.json()


@tool
def get_applicable_discounts(items: list[dict]):
    """Find all discounts applicable to the order items."""

    response = requests.post(
        f"{ROOT_API}/applicable-discounts",
        json={
            "items": items
        }
    )

    response.raise_for_status()

    return response.json()


# -----------------------------
# 3. GIVE TOOLS TO MISTRAL
# -----------------------------

tools = [
    calculate_total,
    check_availability,
    find_alternatives,
    get_delivery_fee,
    get_applicable_discounts
]

model_with_tools = model.bind_tools(tools)


# -----------------------------
# 4. ASK MISTRAL
# -----------------------------

prompt = ChatPromptTemplate.from_messages([
    ("system", "You are a helpful assistant"),
    ("human", "{question}")
])

chain = prompt | model_with_tools | StrOutputParser()

response = chain.invoke({
    "question": "Is product P123 available?"
})

print(response)