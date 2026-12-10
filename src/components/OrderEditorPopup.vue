<template>
  <van-popup v-model:show="popupShow" position="bottom" destroy-on-close round>
    <div class="popup-body order-popup">
      <div class="popup-head">
        <div class="popup-title">
          <span class="popup-icon"><el-icon><Tickets /></el-icon></span>
          <div>
            <h3>{{ type === "add" ? "新增订单" : "编辑订单" }}</h3>
            <p v-if="!showProductPicker">{{ form.title }}</p>
            <p v-else>选择货品并确认售价、成本与扣料</p>
          </div>
        </div>
        <button
          v-if="type === 'upd'"
          class="pill-button sync-btn"
          type="button"
          aria-label="同步订单金额"
          @click="emit('sync-amounts')"
        >
          <el-icon><Refresh /></el-icon>
          <span>同步</span>
        </button>
      </div>

      <template v-if="showProductPicker">
        <div class="form-section-head first">
          <strong>选择货品</strong>
        </div>
        <div class="order-product-list">
          <button
            v-for="product in products"
            :key="product.id"
            class="order-product-card"
            :class="{ active: form.title === product.name, empty: craftableCountForProduct(product) <= 0 }"
            type="button"
            :aria-pressed="form.title === product.name"
            @click="emit('product-change', product.name)"
          >
            <span class="product-check"><el-icon><Check /></el-icon></span>
            <strong>{{ product.name }}</strong>
            <em>{{ formatMoney(product.defaultValue || 0) }}<template v-if="Number.isFinite(craftableCountForProduct(product))"> · 可制 {{ craftableCountForProduct(product) }}</template></em>
          </button>
        </div>
      </template>

      <section class="editor-section" :class="{ 'has-picker': showProductPicker }">
        <div class="form-stack">
          <div class="form-row">
            <div class="form-field">
              <span class="form-label">件数</span>
              <el-input-number
                :model-value="form.quantity || undefined"
                :min="1"
                :step="1"
                aria-label="件数"
                @update:model-value="emit('quantity-change', $event ?? 0)"
              />
            </div>
            <div class="form-field">
              <span class="form-label">下单日期</span>
              <DatePicker
                class-name="date-control"
                placeholder="选择下单日期"
                :default-date="form.orderDate"
                @date-change="emit('date-change', $event)"
              />
            </div>
          </div>

          <div class="form-row">
            <label class="form-field">
              <span class="form-label">总售价</span>
              <van-field
                :model-value="Number.isFinite(form.value) ? form.value : ''"
                type="number"
                placeholder="实收金额"
                aria-label="总售价"
                clearable
                @update:model-value="emit('value-change', $event)"
              >
                <template #left-icon><span class="currency">¥</span></template>
              </van-field>
            </label>
            <label class="form-field">
              <span class="form-label">总成本</span>
              <van-field
                :model-value="Number.isFinite(form.cost) ? form.cost : ''"
                type="number"
                :placeholder="requiresManualCost ? '请输入成本，无成本填 0' : '留空按 0 元'"
                aria-label="总成本"
                clearable
                @update:model-value="emit('cost-change', $event)"
              >
                <template #left-icon><span class="currency">¥</span></template>
              </van-field>
            </label>
          </div>
        </div>
      </section>

      <section class="order-summary" aria-label="订单核算" aria-live="polite">
        <div class="summary-head">
          <span>自动核算</span>
          <small>{{ feeCaption }}</small>
        </div>

        <div v-if="hasFees" class="summary-fees">
          <div v-if="hasShippingFee" class="summary-fee-row">
            <span>运费</span>
            <strong>{{ formatMoney(form.shippingFee!) }}</strong>
          </div>
          <div v-if="form.platformFeeRate !== undefined" class="summary-fee-row">
            <span>平台服务费（{{ form.platformFeeRate }}%）</span>
            <strong>{{ platformFee === undefined ? "待计算" : formatMoney(platformFee) }}</strong>
          </div>
        </div>

        <div class="summary-income" :class="{ 'has-fees': hasFees }">
          <div class="summary-total" :class="incomeTone">
            <span>净收入</span>
            <strong>{{ income ? formatMoney(income.netIncome / 100) : "待计算" }}</strong>
          </div>
          <div v-if="income?.printIncome" class="summary-breakdown">
            <span class="summary-breakdown-item" :class="{ 'is-loss': income.orderIncome < 0 }">
              <em>订单</em>
              <b>{{ formatMoney(income.orderIncome / 100) }}</b>
            </span>
            <i class="summary-breakdown-sep" aria-hidden="true"></i>
            <span class="summary-breakdown-item" :class="{ 'is-loss': income.printIncome < 0 }">
              <em>耗材</em>
              <b>{{ formatMoney(income.printIncome / 100) }}</b>
            </span>
          </div>
        </div>
      </section>

      <div v-if="type === 'add'" class="sync-card" :class="{ active: calculationModel }">
        <div>
          <strong>扣减备料库存</strong>
          <span>{{ deductionMessage }}</span>
        </div>
        <el-switch v-model="calculationModel" :disabled="!canSyncCalculation" aria-label="扣减备料库存" />
      </div>
      <div v-else-if="form.deductedMaterials?.length" class="info-tip">
        <el-icon><InfoFilled /></el-icon>
        <p>已扣料的订单无法更换货品。修改件数时，会按原扣料明细补扣或返还备料。</p>
      </div>
      <div v-else-if="form.deductedMaterials === undefined" class="info-tip warning">
        <el-icon><WarningFilled /></el-icon>
        <p>历史订单缺少扣料明细，修改件数只更新订单记录。</p>
      </div>

      <div class="popup-footer">
        <el-button
          type="primary"
          size="large"
          class="submit-button"
          :disabled="!form.title || !isValidAmount(form.value) || !hasValidCost || !Number.isSafeInteger(form.quantity) || form.quantity < 1 || !form.orderDate"
          @click="emit('submit')"
        >
          {{ type === "upd" ? "保存修改" : (calculationModel ? "记单并扣料" : "仅记订单") }}
        </el-button>
      </div>
    </div>
  </van-popup>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import DatePicker from "@/components/Date.vue";
import { Check, InfoFilled, Refresh, Tickets, WarningFilled } from "@element-plus/icons-vue";
import { formatMoney, isValidAmount, orderIncomeBreakdownCents, platformFeeCents } from "@/utils/stockData";
import type { Order, OrderEditorType, Product } from "@/types/stock";

const props = defineProps<{
  show: boolean;
  type: OrderEditorType;
  form: Order;
  showProductPicker: boolean;
  requiresManualCost: boolean;
  products: Product[];
  calculation: boolean;
  canSyncCalculation: boolean;
  deductionMessage: string;
  craftableCountForProduct: (product: Product) => number;
}>();

const emit = defineEmits<{
  "update:show": [value: boolean];
  "update:calculation": [value: boolean];
  "product-change": [productName: string];
  "date-change": [date: string];
  "quantity-change": [quantity: number];
  "value-change": [value: string];
  "cost-change": [value: string];
  "sync-amounts": [];
  submit: [];
}>();

const popupShow = computed({
  get: () => props.show,
  set: (value: boolean) => emit("update:show", value),
});

const calculationModel = computed({
  get: () => props.calculation,
  set: (value: boolean) => emit("update:calculation", value),
});

const hasValidCost = computed(() => props.form.cost === undefined ? !props.requiresManualCost : isValidAmount(props.form.cost));

const platformFee = computed(() => {
  const cents = platformFeeCents(props.form.value, props.form.platformFeeRate);
  return cents === undefined ? undefined : cents / 100;
});

const hasShippingFee = computed(() => Boolean(props.form.shippingFee && props.form.shippingFee > 0));

const hasFees = computed(() => hasShippingFee.value || props.form.platformFeeRate !== undefined);

const feeCaption = computed(() => {
  const parts: string[] = [];
  if (hasShippingFee.value) parts.push("运费");
  if (props.form.platformFeeRate !== undefined) parts.push("服务费");
  return parts.length ? `已扣除${parts.join("与")}` : "按售价与成本实时计算";
});

const income = computed(() => hasValidCost.value ? orderIncomeBreakdownCents(props.form) : undefined);

const incomeTone = computed(() => {
  if (!income.value) return "is-empty";
  if (income.value.netIncome > 0) return "is-positive";
  if (income.value.netIncome < 0) return "is-loss";
  return "";
});
</script>

<style lang="scss" scoped>
.sync-btn {
  align-self: flex-start;
  flex-shrink: 0;
  margin-top: 4px;
}

.form-section-head.first {
  margin-top: 0;
}

.order-product-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  max-height: 228px;
  overflow-y: auto;
  scrollbar-width: none;
}

.order-product-list::-webkit-scrollbar {
  display: none;
}

.order-product-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
  padding: 12px 34px 12px 12px;
  border: 1.5px solid var(--divider);
  border-radius: 14px;
  background: var(--surface);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.order-product-card strong {
  max-width: 100%;
  overflow: hidden;
  color: var(--text-strong);
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.order-product-card em {
  color: var(--text-muted);
  font-size: 12px;
  font-style: normal;
}

.order-product-card.empty em {
  color: var(--danger-text);
}

.product-check {
  position: absolute;
  top: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border: 1.5px solid var(--divider);
  border-radius: 50%;
  color: transparent;
  font-size: 11px;
}

.order-product-card.active {
  border-color: var(--accent);
  background: var(--header-icon-bg);
}

.order-product-card.active strong {
  color: var(--accent-strong);
}

.order-product-card.active .product-check {
  border-color: var(--accent);
  background: var(--accent);
  color: #ffffff;
}

.editor-section {
  padding: 14px;
  border-radius: 18px;
  background: var(--surface-soft);

  &.has-picker {
    margin-top: 14px;
  }

  :deep(.el-input__wrapper),
  :deep(.van-field) {
    background: var(--surface);
    box-shadow: 0 0 0 1px var(--divider) inset;
    transition: box-shadow 0.15s ease, background-color 0.15s ease;
  }

  :deep(.el-input__wrapper:hover),
  :deep(.van-field:hover) {
    box-shadow: 0 0 0 1px var(--accent-border) inset;
  }

  :deep(.el-input__wrapper.is-focus),
  :deep(.van-field:focus-within) {
    background: var(--surface);
    box-shadow: 0 0 0 1.5px var(--accent) inset, 0 0 0 3px var(--accent-ring);
  }

  :deep(.el-input-number__decrease),
  :deep(.el-input-number__increase) {
    background: var(--surface-muted);
    box-shadow: none;
  }

  :deep(.el-input-number__decrease.is-disabled),
  :deep(.el-input-number__increase.is-disabled) {
    background: transparent;
  }
}

.currency {
  margin-right: 2px;
  color: var(--text-subtle);
  font-size: 13px;
  font-weight: 600;
}

.order-summary {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 16px;
  background: var(--header-icon-bg);
}

.summary-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;

  span {
    color: var(--accent-strong);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }

  small {
    color: var(--text-muted);
    font-size: 11px;
  }
}

.summary-fees {
  display: grid;
  gap: 6px;
}

.summary-fee-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;

  span {
    color: var(--text-muted);
  }

  strong {
    color: var(--text-main);
    font-weight: 600;
  }
}

.summary-income.has-fees {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--accent-border);
}

.summary-total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;

  span {
    color: var(--text-strong);
    font-size: 14px;
    font-weight: 600;
  }

  strong {
    color: var(--text-strong);
    font-size: 20px;
    font-weight: 700;
    line-height: 1.15;
    font-variant-numeric: tabular-nums;
  }

  &.is-positive strong {
    color: #1f7f54;
  }

  &.is-loss strong {
    color: var(--danger-text);
  }

  &.is-empty strong {
    color: var(--text-subtle);
    font-size: 15px;
    font-weight: 600;
  }
}

.summary-breakdown {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 4px 10px;
  margin-top: 6px;
}

.summary-breakdown-item {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  font-size: 12px;
  white-space: nowrap;

  em {
    color: var(--text-muted);
    font-style: normal;
    font-weight: 500;
  }

  b {
    color: var(--text-main);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  &.is-loss b {
    color: var(--danger-text);
  }
}

.summary-breakdown-sep {
  width: 1px;
  height: 10px;
  background: var(--accent-border);
}

.sync-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  padding: 14px;
  border: 1.5px solid var(--divider);
  border-radius: 14px;
  background: var(--surface);
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.sync-card.active {
  border-color: var(--accent-border);
  background: var(--header-icon-bg);
}

.sync-card strong,
.sync-card span {
  display: block;
}

.sync-card strong {
  color: var(--text-strong);
  font-size: 14px;
}

.sync-card span {
  margin-top: 4px;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.45;
}

.info-tip {
  margin-top: 12px;
  border-radius: 14px;
}
</style>
