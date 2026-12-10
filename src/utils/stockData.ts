import type { RSA } from "otb-toolkit/src/types";
import { sort } from "otb-toolkit/src/utils/data.ts";
import { stockMovementLabels } from "@/types/stock";
import type {
  BackupData,
  Material,
  Order,
  PrintFilament,
  Product,
  ProductEditorForm,
  ProductRecipe,
  ResolvedBackupData,
  StockMovement,
} from "@/types/stock";

export const createId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const legacyMaterialId = (name: string) => `material-${encodeURIComponent(name)}`;

export function recipeQuantities(recipe: ProductRecipe[]) {
  const quantities = new Map<string, number>();
  for (const item of recipe) {
    if (!item.materialId || !Number.isFinite(item.quantity) || item.quantity <= 0) return new Map<string, number>();
    quantities.set(item.materialId, Number(((quantities.get(item.materialId) ?? 0) + item.quantity).toPrecision(15)));
  }
  return quantities;
}

export function requiredMaterialQuantity(perItem: number, count: number) {
  return Number((perItem * count).toPrecision(15));
}

export function createEmptyMaterialForm(): Material {
  return {
    id: "",
    name: "",
    num: 0,
    unitCost: 0,
  };
}

export function createEmptyProductForm(): ProductEditorForm {
  return {
    id: "",
    name: "",
    status: "active",
    platformFeeRate: DEFAULT_PLATFORM_FEE_RATE,
    freeShipping: true,
    shippingFee: 0,
    warningThreshold: DEFAULT_WARNING_THRESHOLD,
    recipe: [],
  };
}

export const DEFAULT_WARNING_THRESHOLD = 1;
export const DEFAULT_PLATFORM_FEE_RATE = 2;

export function isValidPlatformFeeRate(value: unknown): value is number {
  return typeof value === "number" && value >= 0 && value <= 100;
}

export function isValidWarningThreshold(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function craftableStatus(count: number, threshold = DEFAULT_WARNING_THRESHOLD) {
  if (count <= 0) return "danger";
  return count <= threshold ? "warning" : "safe";
}

export function createEmptyOrderForm(): Order {
  return {
    id: "",
    title: "",
    value: 0,
    orderDate: "",
    quantity: 1,
  };
}

export function moneyCents(value: number) {
  return Math.round(Number((value * 100).toPrecision(15)));
}

export function formatMoney(value: number, symbol = "¥") {
  const cents = moneyCents(Math.abs(value));
  const amount = (cents / 100).toFixed(2).replace(/\.00$/, "");
  return (value < 0 && cents > 0 ? "-" : "") + symbol + amount;
}

export function isValidAmount(value: unknown): value is number {
  return typeof value === "number" && value >= 0 && Number.isSafeInteger(moneyCents(value));
}

export const DEFAULT_PRINT_PRICE_MULTIPLIER = 3;

export function removeUnusedPresetFilaments(filaments: PrintFilament[], materials: Material[]) {
  const usedFilamentIds = new Set(materials.map((material) => material.printing?.filamentId));
  return filaments.filter(({ id, name, costPerKg, pricePerGram }) => {
    if (usedFilamentIds.has(id) || pricePerGram !== undefined) return true;
    const isPetgPreset = id === "petg" && name === "PETG" && costPerKg === 38;
    const isPlaPreset = id === "pla" && name === "PLA" && costPerKg === 53;
    return !isPetgPreset && !isPlaPreset;
  });
}

export function isValidPrintPriceMultiplier(value: unknown): value is number {
  return isValidAmount(value) && value > 0;
}

export function printPricePerGram(filament: PrintFilament, multiplier: number) {
  return filament.pricePerGram ?? Number((filament.costPerKg / 1000 * multiplier).toPrecision(15));
}

export function printMaterialAmounts(printing: Material["printing"], filaments: PrintFilament[], multiplier: number) {
  if (!printing || !Number.isFinite(printing.grams) || printing.grams <= 0) return undefined;
  const filament = filaments.find((item) => item.id === printing.filamentId);
  if (!filament) return undefined;
  const cost = printing.grams * (filament.costPerKg / 1000);
  const price = printing.grams * printPricePerGram(filament, multiplier);
  return isValidAmount(cost) && isValidAmount(price) ? { cost, price } : undefined;
}

export function applyPrintMaterialUnitPrices(materials: Material[], filaments: PrintFilament[], multiplier: number) {
  return materials.map((material) => {
    if (!material.printing) return material;
    const amounts = printMaterialAmounts(material.printing, filaments, multiplier);
    if (!amounts) throw new Error("打印耗材配置或用料无效");
    return { ...material, untracked: true, unitCost: amounts.price };
  });
}

export function isPrintFilament(value: unknown): value is PrintFilament {
  if (!value || typeof value !== "object") return false;
  const item = value as PrintFilament;
  return typeof item.id === "string" && Boolean(item.id.trim())
    && typeof item.name === "string" && Boolean(item.name.trim())
    && isValidAmount(item.costPerKg)
    && (item.pricePerGram === undefined || isValidAmount(item.pricePerGram));
}

export function recipeUnitCost(recipe: ProductRecipe[], materials: Material[]) {
  const quantities = recipeQuantities(recipe);
  if (!quantities.size) return undefined;

  const materialsById = new Map(materials.map((material) => [material.id, material]));
  let total = 0;
  for (const [materialId, quantity] of quantities) {
    const material = materialsById.get(materialId);
    if (!material) return undefined;
    total += (material.unitCost ?? 0) * quantity;
  }
  // Keep the fractional cents until the caller has the total for all units.
  return isValidAmount(total) ? total : undefined;
}

export function recipePrintProfit(
  recipe: ProductRecipe[], materials: Material[], filaments: PrintFilament[], multiplier: number,
) {
  const quantities = recipeQuantities(recipe);
  let profit = 0;
  for (const material of materials) {
    const quantity = quantities.get(material.id);
    if (quantity === undefined || !material.printing) continue;
    const amounts = printMaterialAmounts(material.printing, filaments, multiplier);
    if (!amounts) return undefined;
    profit += (amounts.price - amounts.cost) * quantity;
  }
  return profit || undefined;
}

export function isValidPrintProfit(value: unknown): value is number {
  return typeof value === "number" && isValidAmount(Math.abs(value));
}

export function platformFeeCents(value: number, rate = 0) {
  if (!isValidAmount(value) || !isValidPlatformFeeRate(rate)) return undefined;
  return moneyCents(moneyCents(value) / 100 * rate / 100);
}

export function orderIncomeBreakdownCents(
  { value, cost, shippingFee = 0, platformFeeRate, printProfitPerUnit = 0, quantity = 1 }:
  Pick<Order, "value" | "cost" | "shippingFee" | "platformFeeRate" | "printProfitPerUnit"> & { quantity?: number },
) {
  const orderCost = cost ?? 0;
  const fee = platformFeeCents(value, platformFeeRate);
  if (fee === undefined || !isValidAmount(orderCost) || !isValidAmount(shippingFee)) return undefined;
  const printProfit = printProfitPerUnit * quantity;
  if (!isValidPrintProfit(printProfit)) return undefined;
  const orderIncome = moneyCents(value) - moneyCents(orderCost) - moneyCents(shippingFee) - fee;
  const printIncome = Math.sign(printProfit) * moneyCents(Math.abs(printProfit));
  return { orderIncome, printIncome, netIncome: orderIncome + printIncome };
}

export function orderNetIncomeCents(order: Parameters<typeof orderIncomeBreakdownCents>[0]) {
  return orderIncomeBreakdownCents(order)?.netIncome;
}

export function summarizeOrders(orders: Order[]) {
  let revenue = 0;
  let orderIncome = 0;
  let printIncome = 0;
  let hasPrintIncome = false;
  for (const order of orders) {
    revenue += moneyCents(order.value);
    const income = orderIncomeBreakdownCents(order);
    if (!income) continue;
    orderIncome += income.orderIncome;
    printIncome += income.printIncome;
    if (income.printIncome) hasPrintIncome = true;
  }
  return {
    revenue: revenue / 100, netIncome: (orderIncome + printIncome) / 100,
    orderIncome: orderIncome / 100, printIncome: printIncome / 100, hasPrintIncome,
  };
}

export function normalizeMaterials(list: RSA[] | undefined): Material[] {
  const source = Array.isArray(list) ? list : [];
  return source.map((item) => ({
    id: String(item.id || legacyMaterialId(String(item.name || ""))),
    name: String(item.name || ""),
    untracked: item.untracked === true,
    num: Number(item.num || 0),
    unitCost: isValidAmount(item.unitCost) ? item.unitCost : 0,
    printing: item.printing,
  })).filter((item) => item.name);
}

export function normalizeProducts(list: RSA[] | undefined): Product[] {
  const source = Array.isArray(list) ? list : [];
  return source.map((item): Product => {
    const status: Product["status"] = item.status === "inactive" ? "inactive" : "active";
    const freeShipping = item.freeShipping !== false;
    return {
      id: String(item.id || createId("product")),
      name: String(item.name || ""),
      defaultValue: Number(item.defaultValue ?? item.value ?? 0),
      platformFeeRate: isValidPlatformFeeRate(item.platformFeeRate) ? item.platformFeeRate : DEFAULT_PLATFORM_FEE_RATE,
      freeShipping,
      shippingFee: freeShipping && isValidAmount(item.shippingFee) ? moneyCents(item.shippingFee) / 100 : undefined,
      warningThreshold: isValidWarningThreshold(item.warningThreshold) ? item.warningThreshold : DEFAULT_WARNING_THRESHOLD,
      status,
      recipe: Array.isArray(item.recipe)
        ? item.recipe
          .map((recipe: RSA): ProductRecipe => ({
            materialId: String(recipe.materialId || ""),
            quantity: Number(recipe.quantity || 1),
          }))
          .filter((recipe) => recipe.materialId)
        : [],
    };
  }).filter((item) => item.name);
}

export function normalizeOrders(list: RSA[] | undefined): Order[] {
  const source = Array.isArray(list) ? list : [];
  return sort(source.map((item): Order => ({
    id: String(item.id || createId("order")),
    title: String(item.title || ""),
    value: Number(item.value || 0),
    cost: isValidAmount(item.cost) ? moneyCents(item.cost) / 100 : 0,
    printProfitPerUnit: isValidPrintProfit(item.printProfitPerUnit) ? item.printProfitPerUnit : undefined,
    platformFeeRate: isValidPlatformFeeRate(item.platformFeeRate) ? item.platformFeeRate : undefined,
    shippingFee: isValidAmount(item.shippingFee) ? moneyCents(item.shippingFee) / 100 : undefined,
    orderDate: String(item.orderDate || ""),
    quantity: Number.isSafeInteger(item.quantity) && item.quantity > 0 ? item.quantity : 1,
    deductedMaterials: isValidDeduction(item.deductedMaterials) ? item.deductedMaterials : undefined,
  })), "desc", "orderDate");
}

function isValidDeduction(value: unknown): value is ProductRecipe[] {
  if (!Array.isArray(value)) return false;
  const materialIds = new Set<string>();
  for (const item of value) {
    if (
      !item || typeof item.materialId !== "string" || !item.materialId
      || materialIds.has(item.materialId) || !Number.isFinite(item.quantity) || item.quantity <= 0
    ) return false;
    materialIds.add(item.materialId);
  }
  return true;
}

export function resolveBackupList(parsedData: BackupData, primaryKey: keyof BackupData, legacyKey: keyof BackupData) {
  const primaryValue = parsedData[primaryKey];
  const legacyValue = parsedData[legacyKey];
  if (Array.isArray(primaryValue)) return primaryValue;
  if (Array.isArray(legacyValue)) return legacyValue;
  return null;
}

export function resolveBackupData(parsedData: BackupData): ResolvedBackupData {
  const materials = resolveBackupList(parsedData, "materials", "data");
  const products = resolveBackupList(parsedData, "products", "productData");
  const orders = resolveBackupList(parsedData, "orders", "orderData");

  if (!materials || !products || !orders) {
    throw new Error("备份数据不完整");
  }

  const movements: unknown = parsedData.movements ?? [];
  if (!Array.isArray(movements) || !movements.every(isStockMovement)) {
    throw new Error("库存流水格式有误");
  }
  const printFilaments: unknown = parsedData.printFilaments === undefined ? [] : parsedData.printFilaments;
  if (!Array.isArray(printFilaments) || !printFilaments.every(isPrintFilament)
    || new Set(printFilaments.map((item) => item.id)).size !== printFilaments.length
    || new Set(printFilaments.map((item) => item.name.trim().toLowerCase())).size !== printFilaments.length) {
    throw new Error("打印耗材配置格式有误");
  }
  const printPriceMultiplier: unknown = parsedData.printPriceMultiplier === undefined
    ? DEFAULT_PRINT_PRICE_MULTIPLIER
    : parsedData.printPriceMultiplier;
  if (!isValidPrintPriceMultiplier(printPriceMultiplier)) throw new Error("打印定价倍率无效");
  return { materials, products, orders, movements, printFilaments, printPriceMultiplier };
}

function isStockMovement(value: unknown): value is StockMovement {
  if (!value || typeof value !== "object") return false;
  const item = value as StockMovement;
  return typeof item.id === "string" && typeof item.materialId === "string"
    && typeof item.materialName === "string" && typeof item.timestamp === "string"
    && Number.isFinite(Date.parse(item.timestamp))
    && Object.prototype.hasOwnProperty.call(stockMovementLabels, item.reason)
    && Number.isFinite(item.delta) && Number.isFinite(item.balance)
    && (item.orderId === undefined || typeof item.orderId === "string")
    && (item.orderTitle === undefined || typeof item.orderTitle === "string");
}

function backupNumber(value: unknown) {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim()) return Number(value);
  return Number.NaN;
}

function isValidOrderDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function assertValidBackupData({ materials, products, orders, printFilaments, printPriceMultiplier }: ResolvedBackupData) {
  if (materials.some((item) => item?.printing !== undefined
    && !printMaterialAmounts(item.printing, printFilaments, printPriceMultiplier))) {
    throw new Error("打印备料配置或用料无效");
  }
  if (materials.some((material) => {
    const quantity = backupNumber(material?.num ?? 0);
    return !Number.isFinite(quantity) || quantity < 0;
  })) {
    throw new Error("备料库存数量无效");
  }
  if (orders.some((order) => !isValidAmount(backupNumber(order?.value)))) {
    throw new Error("订单售价无效");
  }
  if (orders.some((order) => !isValidOrderDate(order?.orderDate))) {
    throw new Error("订单日期无效");
  }
  if (products.some((product) => !isValidAmount(backupNumber(product?.defaultValue ?? product?.value ?? 0)))) {
    throw new Error("货品默认售价无效");
  }
  if (products.some((product) => product?.warningThreshold !== undefined && !isValidWarningThreshold(product.warningThreshold))) {
    throw new Error("货品预警阈值无效");
  }
  if (materials.some((material) => material?.unitCost != null && !isValidAmount(material.unitCost))
    || orders.some((order) => order?.cost != null && !isValidAmount(order.cost))) {
    throw new Error("成本金额无效");
  }
  if (orders.some((order) => order?.printProfitPerUnit !== undefined
    && (!isValidPrintProfit(order.printProfitPerUnit)
      || !isValidPrintProfit(order.printProfitPerUnit * (order.quantity ?? 1))))) {
    throw new Error("订单耗材利润无效");
  }
  if (products.some((product) => product?.freeShipping !== undefined && typeof product.freeShipping !== "boolean")
    || [...products, ...orders].some((item) => item?.shippingFee !== undefined && !isValidAmount(item.shippingFee))) {
    throw new Error("运费配置无效");
  }
  if (orders.some((order) => order?.deductedMaterials !== undefined && !isValidDeduction(order.deductedMaterials))) {
    throw new Error("订单扣料明细无效");
  }
  if ([...products, ...orders].some((item) => item?.platformFeeRate !== undefined && !isValidPlatformFeeRate(item.platformFeeRate))) {
    throw new Error("平台服务费率无效");
  }
  if (orders.some((order) => order?.quantity !== undefined && (!Number.isSafeInteger(order.quantity) || order.quantity <= 0))) {
    throw new Error("订单数量无效");
  }
  const normalizedMaterials = normalizeMaterials(materials);
  const normalizedProducts = normalizeProducts(products);
  const normalizedOrders = normalizeOrders(orders);

  if (
    normalizedMaterials.length !== materials.length
    || normalizedProducts.length !== products.length
    || normalizedOrders.length !== orders.length
  ) {
    throw new Error("备份字段不完整");
  }

  const materialIds = new Set(normalizedMaterials.map((item) => item.id));
  const productIds = new Set(normalizedProducts.map((item) => item.id));
  const orderIds = new Set(normalizedOrders.map((item) => item.id));
  if (materialIds.size !== normalizedMaterials.length || productIds.size !== normalizedProducts.length
    || orderIds.size !== normalizedOrders.length) {
    throw new Error("备料、货品或订单中存在重复 ID");
  }
  const hasInvalidRecipe = normalizedProducts.some((product) => {
    return product.recipe.some((recipe) => !materialIds.has(recipe.materialId));
  });

  if (hasInvalidRecipe) {
    throw new Error("货品配方引用了不存在的备料");
  }
}
