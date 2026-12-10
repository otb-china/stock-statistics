<template>
  <van-popup v-model:show="popupShow" position="bottom" round destroy-on-close>
    <div class="popup-body material-editor-popup">
      <div class="popup-head">
        <div class="popup-title">
          <span class="popup-icon">
            <el-icon><Printer v-if="form.printing" /><Box v-else /></el-icon>
          </span>
          <div>
            <h3>{{ type === "add" ? "新增备料" : "编辑备料" }}</h3>
            <p v-if="form.printing">归类为打印耗材 · 按用料克重核算成本</p>
            <p v-else-if="form.untracked">不记库存 · 仅参与配方成本核算</p>
            <p v-else>{{ type === "add" ? "录入备料名称和当前库存" : "修改库存会记录为盘点调整" }}</p>
          </div>
        </div>
        <button
          v-if="type === 'edit' && !form.printing && !form.untracked"
          class="pill-button history-btn"
          type="button"
          aria-label="查看库存流水"
          @click="emit('history', form)"
        >
          <el-icon><Tickets /></el-icon>
          <span>流水</span>
        </button>
      </div>

      <div
        v-if="printFilaments.length"
        class="type-segment"
        :class="{ 'is-printing': Boolean(form.printing) }"
        role="radiogroup"
        aria-label="备料类型"
      >
        <span class="type-thumb" aria-hidden="true" />
        <button
          type="button"
          role="radio"
          :aria-checked="!form.printing"
          :class="{ active: !form.printing }"
          @click="changeMaterialType(false)"
        >
          <el-icon><Box /></el-icon>
          <span>普通备料</span>
        </button>
        <button
          type="button"
          role="radio"
          :aria-checked="Boolean(form.printing)"
          :class="{ active: Boolean(form.printing) }"
          @click="changeMaterialType(true)"
        >
          <el-icon><Printer /></el-icon>
          <span>打印备料</span>
        </button>
      </div>

      <section class="editor-section">
        <div class="form-stack">
          <label class="form-field">
            <span class="form-label">备料名称</span>
            <el-input v-model="form.name" :placeholder="form.printing ? '例如：打印外壳、挡水装置' : '例如：珍珠、包装盒'" maxlength="30" clearable />
          </label>

          <template v-if="form.printing">
            <div class="print-grid">
              <div class="form-field">
                <span class="form-label">
                  <span>打印耗材</span>
                  <button class="inline-action" type="button" @click="openFilamentConfig">配置</button>
                </span>
                <el-select
                  ref="filamentSelectRef"
                  v-model="form.printing.filamentId"
                  popper-class="filament-select-popper"
                  :placeholder="printFilaments.length ? '选择耗材' : '请先配置'"
                  aria-label="打印耗材"
                >
                  <el-option
                    v-for="filament in printFilaments"
                    :key="filament.id"
                    :label="filament.name"
                    :value="filament.id"
                  >
                    <span class="filament-option">
                      <span>{{ filament.name }}</span>
                      <small>{{ formatMoney(filament.costPerKg) }}/kg</small>
                    </span>
                  </el-option>
                </el-select>
              </div>

              <div class="form-field">
                <span class="form-label">每份用料</span>
                <el-input-number
                  :model-value="form.printing.grams || undefined"
                  :min="0"
                  :controls="false"
                  placeholder="输入克重"
                  aria-label="每份用料（g）"
                  @update:model-value="form.printing.grams = $event ?? 0"
                >
                  <template #suffix>g</template>
                </el-input-number>
              </div>
            </div>
          </template>
          <template v-else>
            <label class="form-field">
              <span class="form-label">单件成本</span>
              <el-input-number
                :model-value="form.unitCost"
                :min="0"
                :controls="false"
                placeholder="输入单件成本"
                aria-label="单件成本"
                @update:model-value="form.unitCost = $event ?? undefined"
              >
                <template #prefix>¥</template>
              </el-input-number>
            </label>

            <div class="form-field">
              <div class="form-label" :class="{ 'stock-label-collapsed': form.untracked }">
                <span>
                  库存数量
                  <small v-if="!form.untracked && type === 'edit' && originalNum !== null && form.num !== originalNum">
                    原库存 {{ originalNum }} → {{ form.num }}
                  </small>
                </span>
                <span class="untracked-toggle">
                  <small>不记库存</small>
                  <el-switch v-model="form.untracked" size="small" aria-label="不记库存" />
                </span>
              </div>
              <template v-if="!form.untracked">
                <el-input-number v-model="form.num" :min="0" :max="100000" aria-label="库存数量" />
                <div class="quick-steps">
                  <button v-for="step in quickSteps" :key="step" type="button" @click="addStock(step)">+{{ step }}</button>
                </div>
              </template>
            </div>
          </template>
        </div>
      </section>

      <section
        v-if="form.printing"
        class="print-summary"
        :class="{ 'is-empty': !printAmounts }"
        aria-label="自动核算结果"
        aria-live="polite"
      >
        <div class="print-summary-head">
          <span>自动核算</span>
          <small>按耗材与用料实时计算</small>
        </div>
        <div class="print-summary-cols">
          <div class="print-metric">
            <span>单价成本</span>
            <strong>{{ printAmounts ? formatMoney(printAmounts.cost) : "—" }}</strong>
            <small v-if="selectedFilament">¥{{ formatUnitPrice(selectedFilament.costPerKg / 1000) }}/g</small>
          </div>
          <div class="print-metric is-price">
            <span>单价定价</span>
            <strong>{{ printAmounts ? formatMoney(printAmounts.price) : "—" }}</strong>
            <small v-if="selectedFilamentPricePerGram !== undefined">¥{{ formatUnitPrice(selectedFilamentPricePerGram) }}/g</small>
          </div>
        </div>
        <div class="print-profit-row" :class="printProfitTone">
          <span class="print-profit-label">
            <span>耗材利润</span>
            <small>每份定价减成本</small>
          </span>
          <strong>{{ printProfit !== undefined ? formatMoney(printProfit) : "—" }}</strong>
        </div>
      </section>

      <section v-if="type === 'add' && products.length" class="editor-section">
        <div class="form-section-head">
          <strong>关联货品 <small v-if="productLinks.length">{{ productLinks.length }}</small></strong>
          <span class="section-optional">选填</span>
        </div>
        <div class="form-stack">
          <button
            class="product-picker-trigger"
            :class="{ selected: productLinks.length }"
            type="button"
            aria-label="关联货品"
            aria-haspopup="dialog"
            :aria-expanded="productPickerShow"
            data-no-swipe-close
            @click="openProductPicker"
          >
            <span>{{ selectedProductsText || "请选择货品" }}</span>
            <el-icon aria-hidden="true"><ArrowDown /></el-icon>
          </button>
          <div v-if="productLinks.length">
            <span class="form-label">{{ form.printing ? "每件用量（份）" : "每件用量" }}</span>
            <div v-for="link in productLinks" :key="link.productId" class="product-link-row">
              <span>{{ productNames.get(link.productId) }}</span>
              <el-input-number
                v-model="link.quantity"
                :min="1"
                :max="1000"
                :aria-label="`${productNames.get(link.productId)}每件用量`"
              />
            </div>
          </div>
        </div>
      </section>

      <div v-if="type === 'add' || hasChanges" class="popup-footer">
        <el-button
          type="primary"
          size="large"
          class="submit-button"
          :disabled="!form.name.trim() || (form.printing ? !printAmounts : !isValidAmount(form.unitCost))"
          @click="emit('submit')"
        >
          {{ type === "add" ? "添加备料" : "保存修改" }}
        </el-button>
      </div>
    </div>
  </van-popup>

  <van-popup v-model:show="productPickerShow" position="bottom" round teleport="body" destroy-on-close aria-label="关联货品">
    <div class="popup-body picker-body">
      <div class="popup-head picker-head MB12">
        <h3>关联货品</h3>
        <div class="picker-head-meta">
          <span>已选 {{ selectedProductIds.length }} / {{ products.length }}</span>
          <button v-if="selectedProductIds.length" class="picker-clear" type="button" @click="clearSelectedProducts">清空</button>
        </div>
      </div>
      <div class="picker-list" data-no-swipe-close>
        <button
          v-for="product in products"
          :key="product.id"
          class="picker-item"
          :class="{ checked: selectedProductIds.includes(product.id) }"
          type="button"
          :aria-pressed="selectedProductIds.includes(product.id)"
          @click="toggleProductSelection(product.id)"
        >
          <span class="picker-check"><el-icon><Check /></el-icon></span>
          <span class="picker-name">{{ product.name }}</span>
          <small>{{ formatMoney(product.defaultValue || 0) }} · {{ product.recipe.length }} 种备料</small>
        </button>
      </div>
      <div class="popup-footer">
        <el-button class="submit-button" type="primary" @click="productPickerShow = false">
          完成{{ selectedProductIds.length ? `（${selectedProductIds.length}）` : "" }}
        </el-button>
      </div>
    </div>
  </van-popup>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import { ArrowDown, Box, Check, Printer, Tickets } from "@element-plus/icons-vue";
import { formatMoney, isValidAmount, moneyCents, printMaterialAmounts, printPricePerGram } from "@/utils/stockData";
import type { EditorType, Material, MaterialProductLink, PrintFilament, Product } from "@/types/stock";

const props = defineProps<{
  show: boolean;
  type: EditorType;
  form: Material;
  products: Product[];
  productLinks: MaterialProductLink[];
  printFilaments: PrintFilament[];
  printPriceMultiplier: number;
}>();

const emit = defineEmits<{
  "update:show": [value: boolean];
  submit: [];
  history: [item: Material];
  "select-products": [productIds: string[]];
  "configure-printing": [];
}>();

const quickSteps = [2, 5, 10];
const printAmounts = computed(() => printMaterialAmounts(props.form.printing, props.printFilaments, props.printPriceMultiplier));
const printProfit = computed(() => (printAmounts.value ? printAmounts.value.price - printAmounts.value.cost : undefined));
const printProfitTone = computed(() => {
  if (printProfit.value === undefined) return "";
  const cents = moneyCents(printProfit.value);
  if (cents > 0) return "is-positive";
  if (cents < 0) return "is-loss";
  return "";
});
const selectedFilament = computed(() => {
  const id = props.form.printing?.filamentId;
  return id ? props.printFilaments.find((item) => item.id === id) : undefined;
});
const selectedFilamentPricePerGram = computed(() => {
  return selectedFilament.value ? printPricePerGram(selectedFilament.value, props.printPriceMultiplier) : undefined;
});
interface MaterialSnapshot {
  name: string;
  num: number;
  unitCost: number | undefined;
  untracked: boolean;
  printing?: { filamentId: string; grams: number };
}

const originalNum = ref<number | null>(null);
const initialSnapshot = ref<MaterialSnapshot | null>(null);
const printDraft = ref<Material["printing"]>();
const filamentSelectRef = ref<{ blur?: () => void } | null>(null);
const productPickerShow = ref(false);
const productNames = computed(() => new Map(props.products.map((product) => [product.id, product.name])));
const selectedProductIds = computed({
  get: () => props.productLinks.map((link) => link.productId),
  set: (ids: string[]) => emit("select-products", ids),
});
const selectedProductsText = computed(() => selectedProductIds.value.map((id) => productNames.value.get(id)).filter(Boolean).join("、"));

const hasChanges = computed(() => {
  if (props.type !== "edit") return true;
  const init = initialSnapshot.value;
  if (!init) return true;
  if (props.form.name.trim() !== init.name) return true;
  const currPrinting = props.form.printing;
  if (Boolean(currPrinting) !== Boolean(init.printing)) return true;
  if (currPrinting && init.printing) {
    return currPrinting.filamentId !== init.printing.filamentId
      || currPrinting.grams !== init.printing.grams;
  }
  const currUntracked = Boolean(props.form.untracked);
  if (currUntracked !== init.untracked) return true;
  if (props.form.unitCost !== init.unitCost) return true;
  if (!currUntracked && props.form.num !== init.num) return true;
  return false;
});

watch(() => props.show, (show) => {
  if (show) {
    originalNum.value = props.type === "edit" ? props.form.num : null;
    initialSnapshot.value = props.type === "edit"
      ? {
        name: props.form.name.trim(),
        num: props.form.num,
        unitCost: props.form.unitCost,
        untracked: Boolean(props.form.untracked),
        printing: props.form.printing ? { ...props.form.printing } : undefined,
      }
      : null;
    printDraft.value = props.form.printing;
  } else {
    productPickerShow.value = false;
  }
}, { immediate: true });

watch(() => props.printFilaments, (filaments) => {
  if (!props.form.printing) return;
  if (!filaments.length) {
    changeMaterialType(false);
  } else if (!selectedFilament.value) {
    props.form.printing.filamentId = filaments[0].id;
  }
});

const popupShow = computed({
  get: () => props.show,
  set: (value: boolean) => emit("update:show", value),
});

function formatUnitPrice(value: number) {
  return String(Number(value.toPrecision(15)));
}

function addStock(step: number) {
  props.form.num = Math.min(100000, Number(((props.form.num || 0) + step).toPrecision(15)));
}

function changeMaterialType(printing: boolean) {
  if (Boolean(props.form.printing) === printing) return;
  if (printing) {
    const firstFilament = props.printFilaments[0];
    if (!firstFilament) return;
    const previousFilament = props.printFilaments.find((item) => item.id === printDraft.value?.filamentId);
    props.form.printing = {
      filamentId: (previousFilament ?? firstFilament).id,
      grams: printDraft.value?.grams ?? 0,
    };
  } else {
    printDraft.value = props.form.printing;
    props.form.printing = undefined;
  }
}

function openFilamentConfig() {
  filamentSelectRef.value?.blur?.();
  emit("configure-printing");
}

function openProductPicker() {
  const focused = document.activeElement;
  if (focused instanceof HTMLInputElement) focused.blur();
  productPickerShow.value = true;
}

function toggleProductSelection(productId: string) {
  const current = selectedProductIds.value;
  selectedProductIds.value = current.includes(productId)
    ? current.filter((id) => id !== productId)
    : [...current, productId];
}

function clearSelectedProducts() {
  selectedProductIds.value = [];
}
</script>

<style lang="scss" scoped>
.history-btn {
  align-self: flex-start;
  flex-shrink: 0;
  margin-top: 4px;
}

.type-segment {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  height: 42px;
  margin-bottom: 12px;
  padding: 3px;
  border-radius: 13px;
  background: var(--surface-muted);

  button {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border: 0;
    background: transparent;
    color: var(--text-muted);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    touch-action: manipulation;
    transition: color 0.2s ease;

    .el-icon {
      font-size: 15px;
    }

    &.active {
      color: var(--accent-strong);
      font-weight: 700;
    }
  }
}

.type-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc(50% - 3px);
  border-radius: 10px;
  background: var(--surface);
  box-shadow: 0 2px 6px rgba(20, 40, 60, 0.08);
  transition: transform 0.22s cubic-bezier(0.3, 0.7, 0.4, 1);

  .is-printing & {
    transform: translateX(100%);
  }
}

.editor-section {
  padding: 14px;
  border-radius: 18px;
  background: var(--surface-soft);
}

.editor-section + .editor-section,
.print-summary + .editor-section {
  margin-top: 12px;
}

.editor-section .form-section-head {
  margin: 0 0 14px;
}

.editor-section :deep(.el-input__wrapper),
.editor-section :deep(.el-select__wrapper) {
  background: var(--surface);
  box-shadow: 0 0 0 1px var(--divider) inset;
}

.editor-section :deep(.el-input__wrapper:hover),
.editor-section :deep(.el-select__wrapper:hover) {
  box-shadow: 0 0 0 1px var(--accent-border) inset;
}

.editor-section :deep(.el-input__wrapper.is-focus),
.editor-section :deep(.el-select__wrapper.is-focused) {
  background: var(--surface);
  box-shadow: 0 0 0 1.5px var(--accent) inset, 0 0 0 3px var(--accent-ring);
}

.editor-section :deep(.el-input__suffix) {
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 600;
}

.editor-section :deep(.el-input__suffix-inner > :first-child) {
  margin-left: 4px;
}

.editor-section :deep(.el-input-number__decrease),
.editor-section :deep(.el-input-number__increase) {
  background: var(--surface-muted);
  box-shadow: none;
}

.editor-section :deep(.el-input-number__decrease.is-disabled),
.editor-section :deep(.el-input-number__increase.is-disabled) {
  background: transparent;
}

.editor-section .product-picker-trigger {
  background: var(--surface);
  box-shadow: 0 0 0 1px var(--divider) inset;
}

.editor-section .form-section-head strong small {
  background: var(--surface);
}

.print-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 10px;
}

.inline-action {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent-strong);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  touch-action: manipulation;

  &:active {
    opacity: 0.7;
  }
}

.print-summary {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 16px;
  background: var(--header-icon-bg);

  &.is-empty .print-metric strong,
  &.is-empty .print-profit-row strong {
    color: var(--text-subtle);
  }
}

.print-summary-head {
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

.print-summary-cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.print-metric {
  min-width: 0;

  & + .print-metric {
    padding-left: 12px;
    border-left: 1px solid var(--accent-border);
  }

  span,
  strong,
  small {
    display: block;
  }

  span {
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 500;
  }

  strong {
    margin-top: 4px;
    color: var(--text-strong);
    font-size: 19px;
    font-weight: 700;
    line-height: 1.15;
    font-variant-numeric: tabular-nums;
  }

  small {
    margin-top: 3px;
    color: var(--text-subtle);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  &.is-price strong {
    color: var(--accent-strong);
  }
}

.print-profit-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed var(--accent-border);

  strong {
    color: var(--text-strong);
    font-size: 18px;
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
}

.print-profit-label {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;

  span {
    color: var(--text-main);
    font-size: 13px;
    font-weight: 600;
  }

  small {
    color: var(--text-muted);
    font-size: 11px;
  }
}

.section-optional {
  color: var(--text-muted);
  font-size: 12px;
}

.product-picker-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 46px;
  padding: 8px 14px;
  border: 0;
  border-radius: 12px;
  background: var(--field-bg);
  color: var(--text-muted);
  font: inherit;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
}

.product-picker-trigger.selected {
  color: var(--text-strong);
}

.product-picker-trigger span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.product-picker-trigger .el-icon {
  flex-shrink: 0;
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

  h3 {
    margin: 0;
    color: var(--text-strong);
    font-size: 18px;
  }
}

.picker-head-meta {
  display: inline-flex;
  align-items: center;
  gap: 10px;

  span {
    color: var(--text-muted);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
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

  small {
    grid-column: 2;
    margin-top: 2px;
    overflow: hidden;
    color: var(--text-muted);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &.checked {
    border-color: var(--accent);
    background: var(--header-icon-bg);

    .picker-name {
      color: var(--accent-strong);
    }

    .picker-check {
      border-color: var(--accent);
      background: var(--accent);
      color: #ffffff;
    }
  }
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

.product-link-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 116px;
  align-items: center;
  gap: 12px;
  margin-top: 8px;
  color: var(--text-main);
  font-size: 14px;
  overflow-wrap: anywhere;
}

.stock-label-collapsed {
  margin-bottom: 0;
}

.untracked-toggle {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
}

.quick-steps {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.quick-steps button {
  flex: 1;
  height: 34px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: var(--header-icon-bg);
  color: var(--accent-strong);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 0.15s ease, filter 0.15s ease;
}

.quick-steps button:active {
  transform: scale(0.96);
  filter: brightness(0.95);
}
</style>

<style lang="scss">
.filament-select-popper {
  border-radius: 12px !important;

  .filament-option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;

    small {
      color: var(--text-muted);
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
  }
}
</style>
