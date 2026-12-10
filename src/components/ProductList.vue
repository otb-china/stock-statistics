<template>
  <p v-if="!groups.length" class="product-empty">
    还没有货品
  </p>

  <component
    :is="group.inactive ? 'details' : 'div'"
    v-for="group in groups"
    :key="String(group.inactive)"
    class="product-group"
  >
    <summary v-if="group.inactive" class="product-group-summary">
      <span class="summary-label">
        停产货品
        <em class="summary-count">{{ group.items.length }}</em>
      </span>
      <el-icon class="summary-arrow"><ArrowDown /></el-icon>
    </summary>
    <div class="product-list">
      <SwipeRow
        v-for="row in group.items"
        :key="row.product.id"
        :label="row.product.name"
        :actions="[
          group.inactive
            ? { name: '恢复', icon: RefreshLeft, callback: () => emit('toggle-status', row.product) }
            : { name: '停产', icon: VideoPause, tone: 'warning', callback: () => emit('toggle-status', row.product) },
          { name: '删除', icon: Delete, tone: 'danger', callback: () => emit('remove', row.product.id) },
        ]"
      >
        <div
          class="product-item"
          :class="group.inactive ? 'inactive' : 'is-' + row.status"
        >
          <button class="product-main" type="button" :aria-label="'编辑' + row.product.name" @click="emit('edit', row.product)">
            <span class="product-heading">
              <span class="product-title">{{ row.product.name }}</span>
              <b
                v-if="row.profit"
                class="product-profit"
                :class="'is-' + row.profit.tone"
                :title="row.profit.title"
              >{{ row.profit.text }}</b>
            </span>
            <small class="product-meta">{{ row.meta }}</small>
          </button>
          <template v-if="!group.inactive">
            <span
              v-if="row.craftable !== undefined"
              class="product-count"
              :class="'is-' + row.status"
            >
              <strong>{{ row.craftable }}</strong>
              <small>{{ row.craftable <= 0 ? "缺料" : "可制" }}</small>
            </span>
            <button
              class="product-order"
              :class="{ 'is-muted': row.status === 'danger' }"
              type="button"
              :aria-label="'为' + row.product.name + '记单'"
              @click="emit('order', row.product)"
            >记单</button>
          </template>
          <span v-else class="product-paused">已停产</span>
        </div>
      </SwipeRow>
    </div>
  </component>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { ArrowDown, Delete, RefreshLeft, VideoPause } from "@element-plus/icons-vue";
import SwipeRow from "@/components/SwipeRow.vue";
import { craftableStatus, DEFAULT_PLATFORM_FEE_RATE, formatMoney, orderNetIncomeCents, recipeUnitCost } from "@/utils/stockData";
import type { Material, Product, ProductRecipe } from "@/types/stock";

const props = defineProps<{
  products: Product[];
  materials: Material[];
  craftableCountForProduct: (product: Product) => number;
  printProfitForRecipe: (recipe: ProductRecipe[]) => number | undefined;
}>();

const emit = defineEmits<{
  edit: [product: Product];
  order: [product: Product];
  "toggle-status": [product: Product];
  remove: [id: string];
}>();

function productProfitInfo(product: Product) {
  const cost = recipeUnitCost(product.recipe, props.materials);
  if (cost === undefined) return undefined;
  const shippingFee = product.freeShipping === false ? undefined : product.shippingFee;
  const platformFeeRate = product.platformFeeRate ?? DEFAULT_PLATFORM_FEE_RATE;
  const cents = orderNetIncomeCents({
    value: product.defaultValue, cost, shippingFee, platformFeeRate,
    printProfitPerUnit: props.printProfitForRecipe(product.recipe),
  });
  if (cents === undefined) return undefined;
  const amount = cents / 100;
  if (cents > 0) {
    return { text: `赚 ${formatMoney(amount)}`, title: `利润 ${formatMoney(amount)}`, tone: "positive" as const };
  }
  if (cents < 0) {
    return { text: `亏 ${formatMoney(Math.abs(amount))}`, title: `亏损 ${formatMoney(Math.abs(amount))}`, tone: "loss" as const };
  }
  return { text: "平 ¥0", title: "利润 ¥0", tone: "flat" as const };
}

function productMeta(product: Product) {
  const parts: string[] = [];
  if (Number.isFinite(product.defaultValue)) parts.push(`售 ${formatMoney(product.defaultValue)}`);
  parts.push(product.recipe.length ? `${product.recipe.length} 种备料` : "未配置备料");
  return parts.join(" · ");
}

function toProductRow(product: Product) {
  const rawCraftable = props.craftableCountForProduct(product);
  const craftable = Number.isFinite(rawCraftable) ? rawCraftable : undefined;
  return {
    product,
    craftable,
    status: craftable === undefined ? "safe" : craftableStatus(craftable, product.warningThreshold),
    profit: productProfitInfo(product),
    meta: productMeta(product),
  };
}

const groups = computed(() => {
  const visible = props.products;
  return [
    { inactive: false, items: visible.filter((product) => product.status === "active").map(toProductRow) },
    { inactive: true, items: visible.filter((product) => product.status === "inactive").map(toProductRow) },
  ].filter((group) => group.items.length);
});
</script>

<style lang="scss" scoped>
.product-group + .product-group {
  margin-top: 12px;
}

.product-group-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 4px 4px;
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  list-style: none;
}

.product-group + .product-group .product-group-summary {
  padding-top: 12px;
  border-top: 1px solid var(--divider);
}

.product-group-summary::-webkit-details-marker {
  display: none;
}

.summary-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.summary-count {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--surface-muted);
  color: var(--text-muted);
  font-size: 11px;
  font-style: normal;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 16px;
}

details[open] .product-group-summary {
  margin-bottom: 8px;
}

.summary-arrow {
  color: var(--text-subtle);
  transition: transform 0.2s ease;
}

details[open] .summary-arrow {
  transform: rotate(180deg);
}

.product-list {
  display: grid;
  gap: 8px;
}

.product-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 58px;
  padding: 8px 10px 8px 14px;
  border-radius: 14px;
  background: var(--surface-soft);
}

.product-item.is-danger {
  background: var(--danger-bg);
}

@supports (background: color-mix(in srgb, red 50%, white)) {
  .product-item.is-warning {
    background: color-mix(in srgb, var(--warning-bg) 36%, var(--surface-soft));
  }
}

.product-item.inactive {
  opacity: 0.72;
}

.product-main {
  display: grid;
  flex: 1;
  gap: 3px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.product-title {
  overflow: hidden;
  color: var(--text-strong);
  font-size: 15px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.product-heading {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.product-meta {
  overflow: hidden;
  color: var(--text-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.product-profit {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(34, 160, 107, 0.1);
  color: #1f7f54;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
  white-space: nowrap;

  &.is-flat {
    background: rgba(32, 55, 71, 0.06);
    color: var(--text-muted);
  }

  &.is-loss {
    background: var(--danger-bg);
    color: var(--danger-text);
  }
}

.product-count {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
  min-width: 32px;
  line-height: 1.1;
}

.product-count strong {
  color: var(--accent-strong);
  font-size: 18px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.product-count small {
  margin-top: 2px;
  color: var(--text-muted);
  font-size: 11px;
}

.product-count.is-warning strong,
.product-count.is-warning small {
  color: var(--warning-text);
}

.product-count.is-danger strong,
.product-count.is-danger small {
  color: var(--danger-text);
}

.product-count.is-warning small,
.product-count.is-danger small {
  font-weight: 600;
}

.product-order {
  flex-shrink: 0;
  height: 30px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: var(--surface);
  color: var(--accent-strong);
  box-shadow: 0 0 0 1px var(--accent-border) inset;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease;

  &.is-muted {
    background: rgba(255, 255, 255, 0.72);
    color: var(--text-muted);
    box-shadow: 0 0 0 1px var(--divider) inset;
  }
}

.product-order:active {
  transform: scale(0.95);
}

.product-paused {
  flex-shrink: 0;
  padding: 3px 8px;
  border-radius: 999px;
  background: var(--surface-muted);
  color: var(--text-muted);
  font-size: 11px;
}

.product-empty {
  margin: 8px 0 0;
  padding: 8px 0;
  color: var(--text-muted);
  font-size: 12px;
  text-align: center;
}
</style>
