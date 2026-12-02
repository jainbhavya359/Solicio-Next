import { ClientSession } from "mongoose";
import { Products } from "../models/ProductModel";

export interface CompositeRecipeItem {
  productId: { toString(): string };
  qtyRequired: number;
}

export interface CompositeProductLike {
  recipe?: CompositeRecipeItem[];
}

export function calculateCompositeStockFromMap(
  product: CompositeProductLike,
  ingredientQuantities: Map<string, number>
): number {
  if (!product.recipe?.length) return 0;

  let maxUnits = Infinity;

  for (const item of product.recipe) {
    const qty = ingredientQuantities.get(item.productId.toString()) ?? 0;
    if (qty <= 0 || item.qtyRequired <= 0) {
      return 0;
    }
    const possibleUnits = qty / item.qtyRequired;
    maxUnits = Math.min(maxUnits, Math.floor(possibleUnits));
  }

  return maxUnits === Infinity ? 0 : maxUnits;
}

export async function calculateCompositeStock(
  product: CompositeProductLike,
  session: ClientSession | null
): Promise<number> {
  if (!product.recipe?.length) return 0;

  const ids = product.recipe.map((item) => item.productId);
  const ingredients = await Products.find(
    { _id: { $in: ids } },
    { _id: 1, quantity: 1 },
    session ? { session } : undefined
  ).lean();

  const qtyMap = new Map<string, number>();
  for (const ing of ingredients) {
    qtyMap.set(String(ing._id), ing.quantity ?? 0);
  }

  return calculateCompositeStockFromMap(product, qtyMap);
}
