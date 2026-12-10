<template>
  <van-popup v-model:show="popupShow" position="bottom" round destroy-on-close>
    <form class="popup-body filament-popup" @submit.prevent="saveMultiplier">
      <div class="popup-head">
        <div class="popup-title">
          <span class="popup-icon"><el-icon><Printer /></el-icon></span>
          <div>
            <h3>打印耗材配置</h3>
            <p>修改后同步更新相关打印备料的计价</p>
          </div>
        </div>
      </div>

      <section class="multiplier-card">
        <div class="multiplier-copy">
          <span class="multiplier-title">默认定价倍率</span>
          <small>未设固定价时，按每克成本 × 倍率</small>
        </div>
        <el-input-number
          v-model="multiplier"
          class="multiplier-input"
          :controls="false"
          :placeholder="String(DEFAULT_PRINT_PRICE_MULTIPLIER)"
          aria-label="默认定价倍率"
        >
          <template #suffix>倍</template>
        </el-input-number>
      </section>

      <div class="form-section-head">
        <strong>耗材列表 <small>{{ filaments.length }}</small></strong>
        <button class="pill-button" type="button" @click="openAddEditor">
          <el-icon><Plus /></el-icon>
          <span>添加耗材</span>
        </button>
      </div>

      <div v-if="filaments.length" class="filament-list">
        <template v-for="filament in filaments" :key="filament.id">
          <SwipeRow
            v-if="!usedFilamentIds.has(filament.id)"
            :label="filament.name"
            :actions="[{ name: '删除', icon: Delete, tone: 'danger', callback: () => removeFilament(filament.id) }]"
            swipe-to-trigger
          >
            <button class="filament-row" type="button" @click="openEditEditor(filament)">
              <span class="filament-info">
                <span class="filament-title">
                  <b>{{ filament.name }}</b>
                </span>
                <small>成本 {{ formatMoney(filament.costPerKg) }}/kg · ¥{{ formatUnitPrice(filament.costPerKg / 1000) }}/g</small>
              </span>
              <span class="filament-price">
                <strong>{{ displayPricePerGram(filament) }}</strong>
                <small :class="{ 'is-fixed': filament.pricePerGram !== undefined }">
                  {{ filament.pricePerGram !== undefined ? "固定定价" : autoMultiplierLabel }}
                </small>
              </span>
              <el-icon class="filament-arrow"><ArrowRight /></el-icon>
            </button>
          </SwipeRow>
          <button v-else class="filament-row" type="button" @click="openEditEditor(filament)">
            <span class="filament-info">
              <span class="filament-title">
                <b>{{ filament.name }}</b>
                <span class="filament-tag">使用中</span>
              </span>
              <small>成本 {{ formatMoney(filament.costPerKg) }}/kg · ¥{{ formatUnitPrice(filament.costPerKg / 1000) }}/g</small>
            </span>
            <span class="filament-price">
              <strong>{{ displayPricePerGram(filament) }}</strong>
              <small :class="{ 'is-fixed': filament.pricePerGram !== undefined }">
                {{ filament.pricePerGram !== undefined ? "固定定价" : autoMultiplierLabel }}
              </small>
            </span>
            <el-icon class="filament-arrow"><ArrowRight /></el-icon>
          </button>
        </template>
      </div>

      <button v-else class="empty-filaments" type="button" @click="openAddEditor">
        <span class="empty-icon"><el-icon><Plus /></el-icon></span>
        <strong>添加打印耗材</strong>
        <span>配置耗材公斤成本后，即可在备料中使用打印备料</span>
      </button>

      <div v-if="multiplierChanged" class="popup-footer">
        <el-button class="submit-button" type="primary" native-type="submit">保存倍率</el-button>
      </div>
    </form>
  </van-popup>

  <van-popup v-model:show="editor.show" position="bottom" round destroy-on-close>
    <form class="popup-body filament-editor-popup" @submit.prevent="submitEditor">
      <div class="popup-head">
        <div class="popup-title">
          <span class="popup-icon"><el-icon><Printer /></el-icon></span>
          <div>
            <h3>{{ editor.mode === "add" ? "添加耗材" : "编辑耗材" }}</h3>
            <p>{{ editor.mode === "edit" && isEditingUsed ? "当前已有打印备料使用该耗材" : "设置耗材公斤成本与每克打印定价" }}</p>
          </div>
        </div>
        <button
          v-if="editor.mode === 'edit' && !isEditingUsed"
          class="head-delete-btn"
          type="button"
          aria-label="删除该耗材"
          @click="removeEditingFilament"
        >
          <el-icon><Delete /></el-icon>
          <span>删除</span>
        </button>
      </div>

      <section class="editor-card">
        <div class="form-stack">
          <label class="form-field">
            <span class="form-label">耗材名称</span>
            <el-input
              v-model="editor.name"
              maxlength="30"
              placeholder="例如：PETG、PLA、ABS"
              clearable
            />
          </label>

          <label class="form-field">
            <span class="form-label">
              <span>公斤成本</span>
              <small v-if="editorCostPerGram !== undefined">折合 ¥{{ formatUnitPrice(editorCostPerGram) }}/g</small>
            </span>
            <el-input-number
              v-model="editor.costPerKg"
              :min="0"
              :controls="false"
              placeholder="输入每公斤采购成本"
              aria-label="公斤成本"
            >
              <template #prefix>¥</template>
              <template #suffix>/kg</template>
            </el-input-number>
          </label>

          <div class="form-field">
            <div class="form-label" :class="{ 'pricing-label-compact': !editor.customPrice }">
              <span>每克打印定价</span>
              <div class="mode-segment" :class="{ 'is-custom': editor.customPrice }" role="radiogroup" aria-label="打印定价方式">
                <span class="mode-thumb" aria-hidden="true" />
                <button
                  type="button"
                  role="radio"
                  :aria-checked="!editor.customPrice"
                  :class="{ active: !editor.customPrice }"
                  @click="setEditorPriceMode(false)"
                >自动</button>
                <button
                  type="button"
                  role="radio"
                  :aria-checked="editor.customPrice"
                  :class="{ active: editor.customPrice }"
                  @click="setEditorPriceMode(true)"
                >固定</button>
              </div>
            </div>
            <el-input-number
              v-if="editor.customPrice"
              v-model="editor.pricePerGram"
              :min="0"
              :controls="false"
              placeholder="输入每克打印定价"
              aria-label="每克打印定价"
            >
              <template #prefix>¥</template>
              <template #suffix>/g</template>
            </el-input-number>
          </div>
        </div>
      </section>

      <section class="editor-preview" :class="{ 'is-empty': editorEffectivePrice === undefined }" aria-live="polite">
        <div class="preview-head">
          <span>核算预览</span>
          <small>{{ editor.customPrice ? "使用固定每克定价" : `按每克成本 × ${previewMultiplierText}` }}</small>
        </div>
        <div class="preview-cols">
          <div class="preview-metric">
            <span>每克成本</span>
            <strong>{{ editorCostPerGram !== undefined ? `¥${formatUnitPrice(editorCostPerGram)}` : "—" }}</strong>
          </div>
          <div class="preview-metric is-price">
            <span>打印定价</span>
            <strong>{{ editorEffectivePrice !== undefined ? `¥${formatUnitPrice(editorEffectivePrice)}` : "—" }}</strong>
          </div>
        </div>
      </section>

      <div v-if="editor.mode === 'add' || editorHasChanges" class="popup-footer">
        <el-button class="submit-button" type="primary" native-type="submit">
          {{ editor.mode === "add" ? "添加耗材" : "保存修改" }}
        </el-button>
      </div>
    </form>
  </van-popup>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import { ArrowRight, Delete, Plus, Printer } from "@element-plus/icons-vue";
import SwipeRow from "@/components/SwipeRow.vue";
import {
  createId, DEFAULT_PRINT_PRICE_MULTIPLIER, formatMoney, isPrintFilament, isValidAmount, isValidPrintPriceMultiplier,
  printPricePerGram,
} from "@/utils/stockData";
import { toastError } from "@/utils/toast";
import type { PrintFilament } from "@/types/stock";

const props = defineProps<{
  show: boolean;
  filaments: PrintFilament[];
  multiplier: number;
  usedFilamentIds: Set<string>;
}>();

const emit = defineEmits<{
  "update:show": [value: boolean];
  save: [filaments: PrintFilament[], multiplier: number];
}>();

const multiplier = ref<number | null | undefined>(props.multiplier);
let pendingEditorClose = false;

const editor = ref({
  show: false,
  mode: "add" as "add" | "edit",
  id: "",
  name: "",
  costPerKg: undefined as number | null | undefined,
  customPrice: false,
  pricePerGram: undefined as number | null | undefined,
});

const popupShow = computed({
  get: () => props.show,
  set: (value: boolean) => emit("update:show", value),
});

const effectiveMultiplier = computed(() => {
  const rate = multiplier.value ?? DEFAULT_PRINT_PRICE_MULTIPLIER;
  return isValidPrintPriceMultiplier(rate) ? rate : undefined;
});

const previewMultiplierText = computed(() => {
  return effectiveMultiplier.value !== undefined ? `${effectiveMultiplier.value} 倍` : "默认倍率";
});

const autoMultiplierLabel = computed(() => {
  return effectiveMultiplier.value !== undefined ? `自动 ×${effectiveMultiplier.value}` : "自动";
});

const multiplierChanged = computed(() => {
  const currentRate = multiplier.value ?? DEFAULT_PRINT_PRICE_MULTIPLIER;
  return currentRate !== props.multiplier;
});

const editingOriginal = computed(() => {
  if (editor.value.mode !== "edit") return undefined;
  return props.filaments.find((item) => item.id === editor.value.id);
});

const isEditingUsed = computed(() => props.usedFilamentIds.has(editor.value.id));

const editorCostPerGram = computed(() => {
  return isValidAmount(editor.value.costPerKg) ? editor.value.costPerKg / 1000 : undefined;
});

const editorEffectivePrice = computed(() => {
  if (editor.value.customPrice) {
    return isValidAmount(editor.value.pricePerGram) ? editor.value.pricePerGram : undefined;
  }
  const rate = effectiveMultiplier.value;
  if (!isValidAmount(editor.value.costPerKg) || rate === undefined) return undefined;
  return printPricePerGram({ id: editor.value.id || "draft", name: editor.value.name, costPerKg: editor.value.costPerKg }, rate);
});

const editorHasChanges = computed(() => {
  if (editor.value.mode === "add") return true;
  const original = editingOriginal.value;
  if (!original) return false;
  const nextPrice = editor.value.customPrice ? (editor.value.pricePerGram ?? undefined) : undefined;
  return editor.value.name.trim() !== original.name
    || editor.value.costPerKg !== original.costPerKg
    || nextPrice !== original.pricePerGram;
});

watch(
  [() => props.show, () => props.multiplier],
  ([show]) => {
    if (!show) {
      editor.value.show = false;
      pendingEditorClose = false;
      return;
    }
    multiplier.value = props.multiplier;
  },
  { immediate: true },
);

watch(
  [() => props.filaments, () => props.multiplier],
  () => {
    if (pendingEditorClose) {
      pendingEditorClose = false;
      editor.value.show = false;
    }
  },
);

watch(() => editor.value.show, (show) => {
  if (!show) pendingEditorClose = false;
});

function formatUnitPrice(value: number) {
  return String(Number(value.toPrecision(15)));
}

function displayPricePerGram(filament: PrintFilament) {
  if (filament.pricePerGram !== undefined) return `¥${formatUnitPrice(filament.pricePerGram)}/g`;
  const rate = effectiveMultiplier.value ?? props.multiplier;
  return `¥${formatUnitPrice(printPricePerGram(filament, rate))}/g`;
}

function resolveMultiplierForSave() {
  const rate = multiplier.value ?? DEFAULT_PRINT_PRICE_MULTIPLIER;
  if (!isValidPrintPriceMultiplier(rate)) {
    toastError("请输入大于 0 的有效定价倍率");
    return undefined;
  }
  return rate;
}

function saveMultiplier() {
  if (!multiplierChanged.value) return;
  const rate = resolveMultiplierForSave();
  if (rate === undefined) return;
  emit("save", props.filaments.map((item) => ({ ...item })), rate);
}

function openAddEditor() {
  editor.value = {
    show: true,
    mode: "add",
    id: createId("filament"),
    name: "",
    costPerKg: undefined,
    customPrice: false,
    pricePerGram: undefined,
  };
}

function openEditEditor(filament: PrintFilament) {
  editor.value = {
    show: true,
    mode: "edit",
    id: filament.id,
    name: filament.name,
    costPerKg: filament.costPerKg,
    customPrice: filament.pricePerGram !== undefined,
    pricePerGram: filament.pricePerGram,
  };
}

function setEditorPriceMode(custom: boolean) {
  if (editor.value.customPrice === custom) return;
  editor.value.customPrice = custom;
  if (custom && editor.value.pricePerGram == null && isValidAmount(editor.value.costPerKg) && effectiveMultiplier.value !== undefined) {
    editor.value.pricePerGram = printPricePerGram(
      { id: editor.value.id || "draft", name: editor.value.name, costPerKg: editor.value.costPerKg },
      effectiveMultiplier.value,
    );
  }
}

function removeFilament(id: string) {
  if (props.usedFilamentIds.has(id)) return;
  const rate = resolveMultiplierForSave();
  if (rate === undefined) return;
  emit("save", props.filaments.filter((item) => item.id !== id).map((item) => ({ ...item })), rate);
}

function removeEditingFilament() {
  if (editor.value.mode !== "edit" || isEditingUsed.value) return;
  const rate = resolveMultiplierForSave();
  if (rate === undefined) return;
  pendingEditorClose = true;
  emit("save", props.filaments.filter((item) => item.id !== editor.value.id).map((item) => ({ ...item })), rate);
}

function submitEditor() {
  if (editor.value.mode === "edit" && !editorHasChanges.value) return;
  const rate = resolveMultiplierForSave();
  if (rate === undefined) return;
  const pricePerGram = editor.value.customPrice ? editor.value.pricePerGram : undefined;
  if (editor.value.customPrice && !isValidAmount(pricePerGram)) {
    toastError("请输入有效的每克打印定价");
    return;
  }
  const candidate: unknown = {
    id: editor.value.id,
    name: editor.value.name.trim(),
    costPerKg: editor.value.costPerKg,
    pricePerGram: pricePerGram ?? undefined,
  };
  if (!isPrintFilament(candidate)) {
    toastError("请填写耗材名称和有效的公斤成本");
    return;
  }
  const duplicate = props.filaments.some((item) =>
    item.id !== candidate.id && item.name.trim().toLowerCase() === candidate.name.toLowerCase(),
  );
  if (duplicate) {
    toastError("耗材名称不能重复");
    return;
  }
  const nextFilaments = editor.value.mode === "add"
    ? [...props.filaments.map((item) => ({ ...item })), candidate]
    : props.filaments.map((item) => (item.id === candidate.id ? candidate : { ...item }));
  pendingEditorClose = true;
  emit("save", nextFilaments, rate);
}
</script>

<style lang="scss" scoped>
.filament-popup,
.filament-editor-popup {
  :deep(.el-input__wrapper) {
    min-height: 44px;
    padding: 0 12px;
    border-radius: 12px;
    background: var(--surface);
    box-shadow: 0 0 0 1px var(--divider) inset;
  }

  :deep(.el-input__wrapper:hover) {
    box-shadow: 0 0 0 1px var(--accent-border) inset;
  }

  :deep(.el-input__wrapper.is-focus) {
    background: var(--surface);
    box-shadow: 0 0 0 1.5px var(--accent) inset, 0 0 0 3px var(--accent-ring);
  }

  :deep(.el-input-number) {
    height: 44px;
    line-height: 44px;
  }

  :deep(.el-input-number.is-without-controls .el-input__wrapper) {
    padding: 0 12px;
  }

  :deep(.el-input__inner),
  :deep(.el-input-number .el-input__inner) {
    font-size: 15px;
    font-weight: 600;
  }

  :deep(.el-input__prefix) {
    color: var(--text-subtle);
    font-size: 13px;
    font-weight: 600;
  }

  :deep(.el-input__prefix-inner > :last-child) {
    margin-right: 4px;
  }

  :deep(.el-input__suffix) {
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 500;
  }

  :deep(.el-input__suffix-inner > :first-child) {
    margin-left: 4px;
  }
}

.multiplier-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 16px;
  background: var(--surface-soft);
}

.multiplier-copy {
  min-width: 0;
}

.multiplier-title {
  display: block;
  color: var(--text-strong);
  font-size: 14px;
  font-weight: 600;
}

.multiplier-copy small {
  display: block;
  margin-top: 2px;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.4;
}

.popup-body.filament-popup .multiplier-card .multiplier-input {
  flex: 0 0 92px;
  width: 92px;
  height: 40px;
  line-height: 40px;

  :deep(.el-input__wrapper) {
    min-height: 40px;
    padding: 0 10px;
    border-radius: 11px;
  }
}

.form-section-head {
  margin: 18px 0 10px;
}

.filament-list {
  display: grid;
  gap: 8px;
}

.filament-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 62px;
  padding: 11px 12px 11px 14px;
  border: 0;
  border-radius: 14px;
  background: var(--surface-soft);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
  transition: background-color 0.15s ease;

  &:active {
    background: var(--surface-muted);
  }
}

.filament-info {
  display: grid;
  flex: 1;
  gap: 3px;
  min-width: 0;

  small {
    overflow: hidden;
    color: var(--text-muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.filament-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;

  b {
    overflow: hidden;
    color: var(--text-strong);
    font-size: 15px;
    font-weight: 700;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.filament-tag {
  flex: 0 0 auto;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--header-icon-bg);
  color: var(--accent-strong);
  font-size: 11px;
  font-weight: 600;
  line-height: 17px;
}

.filament-price {
  flex: 0 0 auto;
  text-align: right;
  line-height: 1.2;

  strong,
  small {
    display: block;
    font-variant-numeric: tabular-nums;
  }

  strong {
    color: var(--accent-strong);
    font-size: 15px;
    font-weight: 700;
  }

  small {
    margin-top: 3px;
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 500;

    &.is-fixed {
      color: var(--text-main);
    }
  }
}

.filament-arrow {
  flex: 0 0 auto;
  color: var(--text-subtle);
  font-size: 14px;
}

.empty-filaments {
  display: grid;
  place-items: center;
  gap: 6px;
  width: 100%;
  padding: 26px 16px;
  border: 1.5px dashed var(--divider);
  border-radius: 16px;
  background: var(--surface-soft);
  font: inherit;
  text-align: center;
  cursor: pointer;
  touch-action: manipulation;

  strong {
    margin-top: 4px;
    color: var(--text-strong);
    font-size: 15px;
  }

  span:last-child {
    max-width: 240px;
    color: var(--text-muted);
    font-size: 12px;
    line-height: 1.5;
  }
}

/* nested filament editor */
.head-delete-btn {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 4px;
  flex: 0 0 auto;
  margin-top: 4px;
  padding: 7px 11px;
  border: 0;
  border-radius: 999px;
  background: var(--danger-bg);
  color: var(--danger-text);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  touch-action: manipulation;

  &:active {
    filter: brightness(0.95);
  }
}

.editor-card {
  padding: 14px;
  border-radius: 18px;
  background: var(--surface-soft);
}

.pricing-label-compact {
  margin-bottom: 0;
}

.mode-segment {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  flex-shrink: 0;
  width: 108px;
  height: 30px;
  padding: 2px;
  border-radius: 9px;
  background: rgba(20, 40, 60, 0.07);

  button {
    position: relative;
    z-index: 1;
    border: 0;
    background: transparent;
    color: var(--text-muted);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    touch-action: manipulation;
    transition: color 0.2s ease;

    &.active {
      color: var(--accent-strong);
    }
  }
}

.mode-thumb {
  position: absolute;
  top: 2px;
  bottom: 2px;
  left: 2px;
  width: calc(50% - 2px);
  border-radius: 7px;
  background: var(--surface);
  box-shadow: 0 1px 3px rgba(20, 40, 60, 0.12);
  transition: transform 0.2s cubic-bezier(0.3, 0.7, 0.4, 1);

  .is-custom & {
    transform: translateX(100%);
  }
}

.editor-preview {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 16px;
  background: var(--header-icon-bg);

  &.is-empty .preview-metric strong {
    color: var(--text-subtle);
  }
}

.preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;

  span {
    color: var(--accent-strong);
    font-size: 11px;
    font-weight: 700;
  }

  small {
    color: var(--text-muted);
    font-size: 11px;
  }
}

.preview-cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.preview-metric {
  min-width: 0;

  & + .preview-metric {
    padding-left: 12px;
    border-left: 1px solid var(--accent-border);
  }

  span,
  strong {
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

  &.is-price strong {
    color: var(--accent-strong);
  }
}
</style>
