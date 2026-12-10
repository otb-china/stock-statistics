<template>
  <van-popup v-model:show="popupShow" position="bottom" round destroy-on-close>
    <div class="popup-body product-editor-body">
      <div class="popup-head">
        <div class="popup-title">
          <span class="popup-icon"><el-icon><Goods /></el-icon></span>
          <div>
            <h3>{{ type === "add" ? "新增货品" : "编辑货品" }}</h3>
            <p>
              <template v-if="finiteCraftableCount !== undefined">
                <span class="head-craftable" :class="'is-' + craftableLevel">可制 {{ finiteCraftableCount }} 件</span> ·
              </template>
              售价与配方成本自动带入新订单
            </p>
          </div>
        </div>
      </div>

      <div class="form-stack">
        <label class="form-field">
          <span class="form-label">货品名称</span>
          <el-input v-model="form.name" placeholder="例如：珍珠手链" maxlength="30" clearable />
        </label>

        <div class="pricing-grid">
          <label class="form-field">
            <span class="form-label">单件售价</span>
            <el-input-number
              :model-value="form.defaultValue"
              :min="0"
              :max="100000"
              :precision="2"
              :controls="false"
              placeholder="输入售价"
              aria-label="单件售价"
              @update:model-value="form.defaultValue = $event ?? undefined"
            >
              <template #prefix>¥</template>
            </el-input-number>
          </label>

          <label class="form-field">
            <span class="form-label">
              <span>平台服务费</span>
              <small v-if="platformFee !== undefined" class="fee-amount" aria-live="polite">{{ formatMoney(platformFee) }}</small>
            </span>
            <el-input-number
              :model-value="form.platformFeeRate"
              :min="0"
              :max="100"
              :controls="false"
              placeholder="费率"
              aria-label="平台服务费率（百分比）"
              @update:model-value="form.platformFeeRate = $event ?? undefined"
            >
              <template #suffix>%</template>
            </el-input-number>
          </label>
        </div>

        <div class="form-field">
          <span class="form-label">
            <span>运费</span>
            <small>{{ form.freeShipping ? "按每笔订单扣除" : "免扣运费" }}</small>
          </span>
          <div class="shipping-field" :class="{ 'is-off': !form.freeShipping }">
            <el-input-number
              :model-value="form.freeShipping ? form.shippingFee : undefined"
              :min="0"
              :controls="false"
              :disabled="!form.freeShipping"
              :placeholder="form.freeShipping ? '输入运费' : '无运费'"
              aria-label="运费"
              @update:model-value="onShippingFeeChange"
            >
              <template v-if="form.freeShipping" #prefix>¥</template>
            </el-input-number>
            <div class="shipping-segment" role="radiogroup" aria-label="是否有运费">
              <span class="shipping-thumb" aria-hidden="true" />
              <button
                type="button"
                role="radio"
                :aria-checked="form.freeShipping"
                :class="{ active: form.freeShipping }"
                @click="enableShipping"
              >有</button>
              <button
                type="button"
                role="radio"
                :aria-checked="!form.freeShipping"
                :class="{ active: !form.freeShipping }"
                @click="disableShipping"
              >无</button>
            </div>
          </div>
        </div>

        <div class="threshold-row">
          <div class="threshold-copy">
            <span class="threshold-title">预警阈值</span>
            <small>可制件数 ≤ 此值时预警</small>
          </div>
          <el-input-number
            :model-value="form.warningThreshold"
            :min="0"
            :precision="0"
            class="compact-stepper"
            aria-label="预警阈值"
            @update:model-value="form.warningThreshold = $event ?? undefined"
          />
        </div>
      </div>

      <div
        class="profit-bar"
        :class="{
          'is-positive': estimatedProfit !== undefined && estimatedProfit > 0,
          'is-loss': estimatedProfit !== undefined && estimatedProfit < 0,
        }"
        aria-live="polite"
      >
        <span class="profit-label">预估单件净利</span>
        <span v-if="estimatedProfit !== undefined" class="profit-value">
          <strong>{{ formatMoney(estimatedProfit) }}</strong>
          <small v-if="profitMargin !== undefined">利润率 {{ profitMargin }}%</small>
        </span>
        <small v-else class="profit-hint">{{ profitPlaceholderText }}</small>
      </div>
      <div v-if="estimatedIncome?.printIncome" class="profit-breakdown">
        <span>订单 {{ formatMoney(estimatedIncome.orderIncome / 100) }}</span>
        <span>耗材 {{ formatMoney(estimatedIncome.printIncome / 100) }}</span>
      </div>

      <div class="recipe-block">
        <div class="recipe-head">
          <strong class="recipe-title">
            配方
            <button
              v-if="form.recipe.length"
              class="recipe-count"
              type="button"
              :aria-label="'编辑配方备料，当前 ' + form.recipe.length + ' 种'"
              @click="openPicker"
            >
              {{ form.recipe.length }} 种<el-icon><EditPen /></el-icon>
            </button>
          </strong>
          <span v-if="form.recipe.length" class="recipe-total" :class="{ 'is-invalid': unitCost === undefined }">
            <template v-if="unitCost !== undefined">合计成本 <b><i>¥</i>{{ formatMoney(unitCost, "") }}</b></template>
            <template v-else>请检查配方</template>
          </span>
        </div>

        <div v-if="type === 'edit' && limitingMaterials" class="recipe-insights">
          <div class="insight-limit" :class="'is-' + craftableLevel">
            <el-icon class="insight-icon"><InfoFilled /></el-icon>
            <span>限制产量：<strong>{{ limitingMaterials }}</strong></span>
          </div>
          <details v-if="sharedList.length" class="shared-details">
            <summary class="shared-summary">
              <span>与其他在售货品共用 {{ sharedList.length }} 种备料</span>
              <el-icon class="shared-arrow"><ArrowDown /></el-icon>
            </summary>
            <p class="shared-text">{{ sharedMaterials }}</p>
          </details>
        </div>

        <div v-if="form.recipe.length" class="recipe-list">
          <SwipeRow
            v-for="(item, index) in form.recipe"
            :key="item.materialId || index"
            class="recipe-swipe"
            :label="materialName(item.materialId)"
            :actions="[{ name: '删除', icon: Delete, tone: 'danger', callback: () => emit('remove-recipe', index) }]"
            swipe-to-trigger
          >
            <div class="recipe-row">
              <span class="recipe-info">
                <span class="recipe-material-title">
                  <b>{{ materialName(item.materialId) }}</b>
                  <span
                    v-if="isLimitingMaterial(item.materialId)"
                    class="recipe-limit-tag"
                    :class="'is-' + craftableLevel"
                  >限产</span>
                  <span class="recipe-price">{{ materialPrice(item.materialId) }}</span>
                </span>
                <small>
                  <span :class="{ 'is-stock-empty': isOutOfStock(item.materialId) }">{{ materialStock(item.materialId) }}</span>
                  <template v-if="itemSubtotal(item)"> · 小计 {{ itemSubtotal(item) }}</template>
                  <template v-else> · {{ materialsById.get(item.materialId)?.printing ? "每件用量（份）" : "每件用量" }}</template>
                </small>
              </span>
              <el-input-number
                v-model="item.quantity"
                :min="1"
                :max="1000"
                class="recipe-quantity"
                :aria-label="materialName(item.materialId) + '每件用量'"
              />
            </div>
          </SwipeRow>
        </div>
        <button v-else class="recipe-empty" type="button" @click="openPicker">
          <span class="empty-icon"><el-icon><Plus /></el-icon></span>
          <strong>选择配方备料</strong>
          <span>勾选做一件需要用到的备料，再填写用量</span>
        </button>
      </div>

      <div class="popup-footer">
        <el-button
          type="primary"
          size="large"
          class="submit-button"
          :disabled="!canSubmit"
          @click="emit('submit')"
        >
          {{ type === "add" ? "添加货品" : "保存修改" }}
        </el-button>
      </div>
    </div>
  </van-popup>

  <van-popup v-model:show="picker.show" position="bottom" round teleport="body" :z-index="2100">
    <div class="popup-body picker-body">
      <div class="popup-head picker-head MB12">
        <h3>选择备料</h3>
        <div class="picker-head-meta">
          <span>已选 {{ picker.selected.length }} / {{ materials.length }}</span>
          <button v-if="picker.selected.length" class="picker-clear" type="button" @click="clearPicked">清空</button>
        </div>
      </div>
      <el-input
        v-if="materials.length > 6 || picker.search"
        v-model="picker.search"
        class="manage-search picker-search"
        placeholder="搜索备料名称"
        aria-label="搜索备料名称"
        :prefix-icon="Search"
        clearable
      />
      <div class="picker-list">
        <button
          v-for="material in pickerMaterials"
          :key="material.id"
          class="picker-item"
          :class="{ checked: picker.selected.includes(material.id) }"
          type="button"
          :aria-pressed="picker.selected.includes(material.id)"
          @click="togglePick(material.id)"
        >
          <span class="picker-check"><el-icon><Check /></el-icon></span>
          <span class="picker-name">{{ material.name }}</span>
          <small>{{ pickerMaterialMeta(material) }}</small>
        </button>
        <p v-if="!pickerMaterials.length" class="picker-empty">没有匹配的备料</p>
      </div>
      <div class="popup-footer">
        <el-button type="primary" size="large" class="submit-button" @click="confirmPicker">
          确定{{ picker.selected.length ? "（" + picker.selected.length + "）" : "" }}
        </el-button>
      </div>
    </div>
  </van-popup>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import { ArrowDown, Check, Delete, EditPen, Goods, InfoFilled, Plus, Search } from "@element-plus/icons-vue";
import SwipeRow from "@/components/SwipeRow.vue";
import {
  craftableStatus,
  formatMoney,
  isValidAmount,
  isValidPlatformFeeRate,
  isValidWarningThreshold,
  orderIncomeBreakdownCents,
  platformFeeCents,
  recipeUnitCost,
} from "@/utils/stockData";
import type { EditorType, Material, ProductEditorForm, ProductRecipe } from "@/types/stock";

const props = defineProps<{
  show: boolean;
  type: EditorType;
  form: ProductEditorForm;
  craftableCount?: number;
  limitingMaterials: string;
  sharedMaterials: string;
  materials: Material[];
  printProfitForRecipe: (recipe: ProductRecipe[]) => number | undefined;
}>();

const emit = defineEmits<{
  "update:show": [value: boolean];
  "set-recipe-materials": [materialIds: string[]];
  "remove-recipe": [index: number];
  submit: [];
}>();

const popupShow = computed({
  get: () => props.show,
  set: (value: boolean) => emit("update:show", value),
});

const picker = ref({ show: false, search: "", selected: [] as string[] });
const lastShippingFee = ref(0);

watch(() => props.show, (show) => {
  if (show) {
    lastShippingFee.value = props.form.freeShipping && props.form.shippingFee && props.form.shippingFee > 0
      ? props.form.shippingFee
      : 0;
  } else {
    picker.value.show = false;
  }
}, { immediate: true });

const materialsById = computed(() => new Map(props.materials.map((item) => [item.id, item])));

function enableShipping() {
  props.form.freeShipping = true;
  if ((!props.form.shippingFee || props.form.shippingFee === 0) && lastShippingFee.value > 0) {
    props.form.shippingFee = lastShippingFee.value;
  }
}

function disableShipping() {
  if (props.form.shippingFee && props.form.shippingFee > 0) {
    lastShippingFee.value = props.form.shippingFee;
  }
  props.form.freeShipping = false;
  props.form.shippingFee = 0;
}

function onShippingFeeChange(value: number | null | undefined) {
  if (!props.form.freeShipping) return;
  const next = value ?? undefined;
  props.form.shippingFee = next;
  if (next !== undefined && next >= 0) lastShippingFee.value = next;
}

const pickerMaterials = computed(() => {
  const query = picker.value.search.trim().toLowerCase();
  return props.materials.filter((material) => material.name.toLowerCase().includes(query));
});

const finiteCraftableCount = computed(() => {
  if (!props.form.recipe.length) return undefined;
  return props.craftableCount !== undefined && Number.isFinite(props.craftableCount)
    ? props.craftableCount
    : undefined;
});

const craftableLevel = computed(() => {
  if (finiteCraftableCount.value === undefined) return "safe";
  return craftableStatus(finiteCraftableCount.value, props.form.warningThreshold);
});

const limitingList = computed(() => props.limitingMaterials ? props.limitingMaterials.split("、").filter(Boolean) : []);
const sharedList = computed(() => props.sharedMaterials ? props.sharedMaterials.split("、").filter(Boolean) : []);
const limitingNameSet = computed(() => new Set(limitingList.value));

function isLimitingMaterial(id: string) {
  if (props.type !== "edit" || !limitingList.value.length || limitingList.value.length > 3) return false;
  const name = materialsById.value.get(id)?.name;
  return Boolean(name && limitingNameSet.value.has(name));
}

function materialName(id: string) {
  return materialsById.value.get(id)?.name ?? "未知备料";
}

function materialStock(id: string) {
  const material = materialsById.value.get(id);
  if (material?.printing) return `${material.printing.grams} g/份`;
  return material?.untracked ? "不记库存" : `库存 ${material?.num ?? 0}`;
}

function isOutOfStock(id: string) {
  const material = materialsById.value.get(id);
  return Boolean(material && !material.untracked && Number(material.num) <= 0);
}

function materialPrice(id: string) {
  const cost = materialsById.value.get(id)?.unitCost;
  return cost === undefined ? "" : formatMoney(cost);
}

function itemSubtotal(item: ProductRecipe) {
  if (!item.quantity || item.quantity <= 1) return "";
  const cost = materialsById.value.get(item.materialId)?.unitCost;
  if (cost === undefined || cost <= 0) return "";
  return formatMoney(cost * item.quantity);
}

function pickerMaterialMeta(material: Material) {
  const parts: string[] = [];
  if (material.unitCost !== undefined) parts.push(formatMoney(material.unitCost));
  parts.push(materialStock(material.id));
  return parts.join(" · ");
}

function openPicker() {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement) focused.blur();
  picker.value = {
    show: true,
    search: "",
    selected: props.form.recipe.map((item) => item.materialId).filter(Boolean),
  };
}

function togglePick(id: string) {
  const selected = picker.value.selected;
  const index = selected.indexOf(id);
  if (index >= 0) selected.splice(index, 1);
  else selected.push(id);
}

function clearPicked() {
  picker.value.selected = [];
}

function confirmPicker() {
  emit("set-recipe-materials", [...picker.value.selected]);
  picker.value.show = false;
}

const unitCost = computed(() => recipeUnitCost(props.form.recipe, props.materials));

const platformFee = computed(() => {
  const { defaultValue, platformFeeRate } = props.form;
  if (defaultValue === undefined || platformFeeRate === undefined) return undefined;
  const cents = platformFeeCents(defaultValue, platformFeeRate);
  return cents === undefined ? undefined : cents / 100;
});

const estimatedIncome = computed(() => {
  const { defaultValue, freeShipping, shippingFee, platformFeeRate } = props.form;
  if (!isValidAmount(defaultValue) || unitCost.value === undefined) return undefined;
  const effectiveShipping = freeShipping ? (isValidAmount(shippingFee) ? shippingFee : undefined) : 0;
  if (effectiveShipping === undefined) return undefined;
  return orderIncomeBreakdownCents({
    value: defaultValue,
    cost: unitCost.value,
    shippingFee: effectiveShipping,
    platformFeeRate,
    printProfitPerUnit: props.printProfitForRecipe(props.form.recipe),
  });
});
const estimatedProfit = computed(() => estimatedIncome.value ? estimatedIncome.value.netIncome / 100 : undefined);

const profitMargin = computed(() => {
  const price = props.form.defaultValue;
  if (estimatedProfit.value === undefined || !price || price <= 0) return undefined;
  return Math.round((estimatedProfit.value / price) * 100);
});

const profitPlaceholderText = computed(() => {
  const hasPrice = isValidAmount(props.form.defaultValue);
  const hasRecipe = props.form.recipe.length > 0;
  if (!hasPrice && !hasRecipe) return "填写售价与配方后估算";
  if (!hasPrice) return "填写售价后估算";
  if (!hasRecipe) return "添加配方后估算";
  if (unitCost.value === undefined) return "请检查配方用量";
  return "完善费用后估算";
});

const canSubmit = computed(() => {
  const { name, defaultValue, warningThreshold, freeShipping, shippingFee, platformFeeRate } = props.form;
  return Boolean(name.trim()
    && unitCost.value !== undefined
    && isValidAmount(defaultValue)
    && isValidPlatformFeeRate(platformFeeRate)
    && isValidWarningThreshold(warningThreshold)
    && (!freeShipping || isValidAmount(shippingFee)));
});
</script>

<style lang="scss" scoped>
.head-craftable {
  color: var(--accent-strong);
  font-weight: 600;
  font-variant-numeric: tabular-nums;

  &.is-warning {
    color: var(--warning-text);
  }

  &.is-danger {
    color: var(--danger-text);
  }
}

.product-editor-body :deep(.el-input__suffix) {
  color: var(--text-muted);
  font-weight: 600;
}

.pricing-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  gap: 12px;
}

.pricing-grid :deep(.el-input-number.is-without-controls .el-input__wrapper) {
  padding: 0 12px;
}

.fee-amount {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.shipping-field {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 46px;
  padding-right: 5px;
  border-radius: 12px;
  background: var(--field-bg);
  box-shadow: 0 0 0 1px transparent inset;
  transition: box-shadow 0.15s ease, background-color 0.15s ease;

  &:hover {
    box-shadow: 0 0 0 1px var(--divider) inset;
  }

  &:has(.el-input__wrapper.is-focus) {
    background: var(--surface);
    box-shadow: 0 0 0 1.5px var(--accent) inset, 0 0 0 4px var(--accent-ring);
  }

  .el-input-number {
    flex: 1;
    min-width: 0;
  }

  :deep(.el-input__wrapper),
  :deep(.el-input__wrapper:hover),
  :deep(.el-input__wrapper.is-focus),
  :deep(.el-input.is-disabled .el-input__wrapper) {
    background: transparent;
    box-shadow: none;
  }

  :deep(.el-input.is-disabled .el-input__inner) {
    color: var(--text-subtle);
    cursor: default;
  }
}

.shipping-segment {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  flex-shrink: 0;
  width: 92px;
  height: 36px;
  padding: 3px;
  border-radius: 10px;
  background: rgba(20, 40, 60, 0.06);

  button {
    position: relative;
    z-index: 1;
    border: 0;
    background: transparent;
    color: var(--text-muted);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    touch-action: manipulation;
    transition: color 0.2s ease;

    &.active {
      color: var(--accent-strong);
    }
  }
}

.shipping-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc(50% - 3px);
  border-radius: 8px;
  background: var(--surface);
  box-shadow: 0 1px 3px rgba(20, 40, 60, 0.12);
  transition: transform 0.22s cubic-bezier(0.3, 0.7, 0.4, 1);

  .is-off & {
    transform: translateX(100%);
  }
}

.threshold-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 2px 0;
}

.threshold-copy {
  min-width: 0;
}

.threshold-title {
  display: block;
  color: var(--text-main);
  font-size: 13px;
  font-weight: 600;
}

.threshold-copy small {
  display: block;
  margin-top: 2px;
  color: var(--text-muted);
  font-size: 12px;
}

.popup-body .threshold-row .compact-stepper,
.popup-body .recipe-row .recipe-quantity {
  flex: 0 0 108px;
  width: 108px;
  height: 36px;
  line-height: 36px;
}

.threshold-row :deep(.compact-stepper .el-input__wrapper) {
  min-height: 36px;
  padding: 0 34px;
  border-radius: 10px;
  background: var(--field-bg);
  box-shadow: none;
}

.threshold-row :deep(.compact-stepper .el-input__wrapper.is-focus) {
  background: var(--surface);
  box-shadow: 0 0 0 1.5px var(--accent) inset, 0 0 0 3px var(--accent-ring);
}

.recipe-row :deep(.recipe-quantity .el-input__wrapper) {
  min-height: 36px;
  padding: 0 34px;
  border-radius: 10px;
  background: var(--surface);
  box-shadow: 0 0 0 1px var(--divider) inset;
}

.recipe-row :deep(.recipe-quantity .el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 1.5px var(--accent) inset, 0 0 0 3px var(--accent-ring);
}

.threshold-row :deep(.compact-stepper .el-input__inner),
.recipe-row :deep(.recipe-quantity .el-input__inner) {
  font-size: 15px;
}

.threshold-row :deep(.el-input-number__decrease),
.threshold-row :deep(.el-input-number__increase),
.recipe-row :deep(.el-input-number__decrease),
.recipe-row :deep(.el-input-number__increase) {
  top: 3px;
  bottom: 3px;
  width: 30px;
  border-radius: 8px;
  background: transparent;
  color: var(--accent-strong);
  font-size: 13px;
  box-shadow: none;
  transition: background-color 0.15s ease;
}

.threshold-row :deep(.el-input-number__decrease:not(.is-disabled):active),
.threshold-row :deep(.el-input-number__increase:not(.is-disabled):active),
.recipe-row :deep(.el-input-number__decrease:not(.is-disabled):active),
.recipe-row :deep(.el-input-number__increase:not(.is-disabled):active) {
  background: var(--surface-soft);
}

.threshold-row :deep(.el-input-number__decrease.is-disabled),
.threshold-row :deep(.el-input-number__increase.is-disabled),
.recipe-row :deep(.el-input-number__decrease.is-disabled),
.recipe-row :deep(.el-input-number__increase.is-disabled) {
  background: transparent;
  color: var(--text-subtle);
  opacity: 0.5;
}

.threshold-row :deep(.el-input-number__decrease),
.recipe-row :deep(.el-input-number__decrease) {
  left: 3px;
}

.threshold-row :deep(.el-input-number__increase),
.recipe-row :deep(.el-input-number__increase) {
  right: 3px;
}

.profit-bar {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--divider);
}

.profit-label {
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 500;
}

.profit-breakdown {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-top: 6px;
  color: var(--text-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.profit-value {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;

  strong {
    color: var(--text-strong);
    font-size: 17px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  small {
    color: var(--text-muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
}

.profit-bar.is-positive .profit-value strong {
  color: #1f7f54;
}

.profit-bar.is-loss .profit-value strong {
  color: var(--danger-text);
}

.profit-hint {
  color: var(--text-subtle);
  font-size: 12px;
}

.recipe-block {
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid var(--divider);
}

.recipe-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.recipe-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-strong);
  font-size: 15px;
}

.recipe-count {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 24px;
  padding: 0 8px 0 9px;
  border: 1px solid var(--accent-border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--accent-strong);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, transform 0.15s ease;

  .el-icon {
    font-size: 12px;
  }

  &:active {
    background: var(--surface-soft);
    transform: scale(0.96);
  }
}

.recipe-total {
  display: inline-flex;
  flex: 1;
  align-items: baseline;
  justify-content: flex-end;
  gap: 6px;
  min-width: 0;
  color: var(--text-muted);
  font-size: 12px;
  white-space: nowrap;

  b {
    color: var(--accent-strong);
    font-size: 17px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;

    i {
      margin-right: 1px;
      font-size: 12px;
      font-style: normal;
    }
  }

  &.is-invalid {
    color: var(--danger-text);
    font-weight: 600;
  }
}

.recipe-insights {
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--surface-soft);
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.5;
}

.insight-limit {
  display: flex;
  align-items: flex-start;
  gap: 6px;

  strong {
    color: var(--text-strong);
    font-weight: 600;
  }
}

.insight-icon {
  flex: 0 0 auto;
  margin-top: 2px;
  color: var(--accent);
  font-size: 13px;
}

.insight-limit.is-warning .insight-icon {
  color: var(--warning-text);
}

.insight-limit.is-danger .insight-icon {
  color: var(--danger-text);
}

.shared-details {
  margin-top: 6px;
}

.shared-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-left: 19px;
  color: var(--text-muted);
  cursor: pointer;
  list-style: none;

  &::-webkit-details-marker {
    display: none;
  }
}

.shared-arrow {
  flex-shrink: 0;
  color: var(--text-subtle);
  transition: transform 0.2s ease;
}

.shared-details[open] .shared-arrow {
  transform: rotate(180deg);
}

.shared-text {
  margin: 4px 0 0;
  padding-left: 19px;
  color: var(--text-subtle);
  font-size: 12px;
  line-height: 1.55;
}

.recipe-list {
  display: grid;
  gap: 8px;
}

.recipe-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 10px 11px 14px;
  background: var(--surface-soft);
}

.recipe-info {
  flex: 1;
  min-width: 0;
}

.recipe-material-title {
  display: flex;
  align-items: center;
  gap: 6px;
}

.recipe-limit-tag {
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--header-icon-bg);
  color: var(--accent-strong);
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
  white-space: nowrap;

  &.is-warning {
    background: var(--warning-bg);
    color: var(--warning-text);
  }

  &.is-danger {
    background: var(--danger-bg);
    color: var(--danger-text);
  }
}

.recipe-price {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(32, 55, 71, 0.06);
  color: var(--text-main);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
  white-space: nowrap;
}

.recipe-price:empty {
  display: none;
}

.recipe-info b,
.recipe-info small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recipe-info b {
  color: var(--text-strong);
  font-size: 15px;
  font-weight: 600;
}

.recipe-info small {
  margin-top: 2px;
  color: var(--text-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.is-stock-empty {
  color: var(--danger-text);
  font-weight: 600;
}

.recipe-empty {
  display: grid;
  place-items: center;
  gap: 6px;
  width: 100%;
  padding: 22px 12px;
  border: 1.5px dashed var(--accent-border);
  border-radius: 16px;
  background: var(--surface-soft);
  font: inherit;
  text-align: center;
  cursor: pointer;
}

.recipe-empty .empty-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  font-size: 18px;
}

.recipe-empty strong {
  color: var(--text-strong);
  font-size: 14px;
}

.recipe-empty > span:last-child {
  color: var(--text-muted);
  font-size: 12px;
}

.picker-body {
  display: flex;
  flex-direction: column;
}

.picker-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.picker-head h3 {
  margin: 0;
  color: var(--text-strong);
  font-size: 18px;
}

.picker-head-meta {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.picker-head-meta span {
  color: var(--text-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.picker-clear {
  padding: 3px 9px;
  border: 0;
  border-radius: 999px;
  background: var(--surface-muted);
  color: var(--text-muted);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  touch-action: manipulation;

  &:active {
    color: var(--danger-text);
    background: var(--danger-bg);
  }
}

.picker-search {
  flex-shrink: 0;
  margin-bottom: 10px;
}

.picker-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.picker-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  column-gap: 8px;
  padding: 10px 11px;
  border: 1.5px solid transparent;
  border-radius: 14px;
  background: var(--surface-soft);
  color: var(--text-main);
  font: inherit;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.picker-item small {
  grid-column: 2;
  margin-top: 2px;
  overflow: hidden;
  color: var(--text-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picker-check {
  display: inline-flex;
  grid-row: span 2;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: 1.5px solid var(--divider);
  border-radius: 50%;
  background: var(--surface);
  color: transparent;
  font-size: 12px;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}

.picker-name {
  overflow: hidden;
  color: var(--text-strong);
  font-size: 14px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picker-item.checked {
  border-color: var(--accent);
  background: var(--header-icon-bg);
}

.picker-item.checked .picker-name {
  color: var(--accent-strong);
}

.picker-item.checked .picker-check {
  border-color: var(--accent);
  background: var(--accent);
  color: #ffffff;
}

.picker-empty {
  grid-column: 1 / -1;
  margin: 0;
  padding: 16px 0;
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}

@media (max-width: 330px) {
  .pricing-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
