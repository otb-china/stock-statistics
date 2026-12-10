<template>
  <van-popup v-model:show="popupShow" position="bottom" round destroy-on-close>
    <form class="popup-body filament-popup" @submit.prevent="save">
      <div class="popup-head">
        <div class="popup-title">
          <span class="popup-icon"><el-icon><Printer /></el-icon></span>
          <div>
            <h3>打印耗材配置</h3>
            <p>修改后同步更新相关打印备料的单位成本</p>
          </div>
        </div>
      </div>

      <section class="multiplier-card">
        <div class="multiplier-copy">
          <span class="multiplier-title">默认定价倍率</span>
          <small>打印定价留空时，按每克成本 × 倍率</small>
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
        <strong>耗材列表 <small>{{ draft.length }}</small></strong>
        <button class="pill-button" type="button" @click="addFilament">
          <el-icon><Plus /></el-icon>
          <span>添加耗材</span>
        </button>
      </div>

      <div v-if="draft.length" class="filament-list">
        <section
          v-for="(filament, index) in draft"
          :key="filament.id"
          :ref="(el) => setCardRef(filament.id, el)"
          class="filament-card"
        >
          <div class="filament-head">
            <el-input
              v-model="filament.name"
              class="filament-name-input"
              maxlength="30"
              placeholder="耗材名称，如 PETG、PLA"
              :aria-label="`耗材 ${index + 1} 名称`"
            />
            <span v-if="usedFilamentIds.has(filament.id)" class="filament-tag">备料使用中</span>
            <button
              v-else
              class="filament-delete"
              type="button"
              :aria-label="`删除耗材 ${index + 1}`"
              @click="draft.splice(index, 1)"
            >
              <el-icon><Delete /></el-icon>
            </button>
          </div>

          <div class="filament-prices">
            <div class="form-field">
              <span class="price-label">
                <span>成本</span>
                <small v-if="costPerGramText(filament)">{{ costPerGramText(filament) }}</small>
              </span>
              <el-input-number
                v-model="filament.costPerKg"
                :min="0"
                :controls="false"
                placeholder="输入成本"
                :aria-label="`耗材 ${index + 1} 公斤成本`"
              >
                <template #prefix>¥</template>
                <template #suffix>/kg</template>
              </el-input-number>
            </div>

            <div class="form-field">
              <span class="price-label">
                <span>打印定价</span>
                <button
                  v-if="filament.pricePerGram != null"
                  class="price-reset"
                  type="button"
                  :aria-label="`恢复耗材 ${index + 1} 的自动定价`"
                  @click="filament.pricePerGram = undefined"
                >恢复自动</button>
                <small v-else class="price-auto">{{ autoMultiplierLabel }}</small>
              </span>
              <el-input-number
                v-model="filament.pricePerGram"
                :min="0"
                :controls="false"
                :placeholder="defaultPrice(filament)"
                :aria-label="`耗材 ${index + 1} 每克打印定价`"
              >
                <template #prefix>¥</template>
                <template #suffix>/g</template>
              </el-input-number>
            </div>
          </div>
        </section>
      </div>

      <button v-else class="empty-filaments" type="button" @click="addFilament">
        <span class="empty-icon"><el-icon><Plus /></el-icon></span>
        <strong>添加打印耗材</strong>
        <span>配置耗材公斤成本后，即可按克重自动核算打印成本</span>
      </button>

      <div class="popup-footer">
        <el-button class="submit-button" type="primary" native-type="submit">保存配置</el-button>
      </div>
    </form>
  </van-popup>
</template>

<script lang="ts" setup>
import { computed, nextTick, ref, watch, type ComponentPublicInstance } from "vue";
import { Delete, Plus, Printer } from "@element-plus/icons-vue";
import {
  createId, DEFAULT_PRINT_PRICE_MULTIPLIER, isPrintFilament, isValidAmount, isValidPrintPriceMultiplier, printPricePerGram,
} from "@/utils/stockData";
import { toastError } from "@/utils/toast";
import type { PrintFilament } from "@/types/stock";

type FilamentDraft = Omit<PrintFilament, "costPerKg" | "pricePerGram"> & {
  costPerKg?: number | null;
  pricePerGram?: number | null;
};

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

const draft = ref<FilamentDraft[]>([]);
const multiplier = ref<number | null | undefined>(props.multiplier);
const cardRefs = new Map<string, HTMLElement>();

const popupShow = computed({
  get: () => props.show,
  set: (value: boolean) => emit("update:show", value),
});

const effectiveMultiplier = computed(() => {
  const rate = multiplier.value ?? DEFAULT_PRINT_PRICE_MULTIPLIER;
  return isValidPrintPriceMultiplier(rate) ? rate : undefined;
});

const autoMultiplierLabel = computed(() => {
  return effectiveMultiplier.value !== undefined ? `自动 ×${effectiveMultiplier.value}` : "自动";
});

watch(() => props.show, (show) => {
  if (!show) return;
  draft.value = props.filaments.map((item) => ({ ...item }));
  multiplier.value = props.multiplier;
}, { immediate: true });

function setCardRef(id: string, el: Element | ComponentPublicInstance | null) {
  if (el instanceof HTMLElement) cardRefs.set(id, el);
  else cardRefs.delete(id);
}

async function addFilament() {
  const id = createId("filament");
  draft.value.push({ id, name: "" });
  await nextTick();
  const card = cardRefs.get(id);
  card?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  card?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
}

function costPerGramText(filament: FilamentDraft) {
  if (!isValidAmount(filament.costPerKg)) return "";
  return `¥${Number((filament.costPerKg / 1000).toPrecision(15))}/g`;
}

function defaultPrice(filament: FilamentDraft) {
  const { id, name, costPerKg } = filament;
  const rate = effectiveMultiplier.value;
  return isValidAmount(costPerKg) && rate !== undefined
    ? String(printPricePerGram({ id, name, costPerKg }, rate))
    : "自动计算";
}

function save() {
  const rate = multiplier.value ?? DEFAULT_PRINT_PRICE_MULTIPLIER;
  if (!isValidPrintPriceMultiplier(rate)) {
    toastError("请输入大于 0 的有效定价倍率");
    return;
  }
  const filaments: unknown[] = draft.value.map(({ id, name, costPerKg, pricePerGram }) => ({
    id, name: name.trim(), costPerKg, pricePerGram: pricePerGram ?? undefined,
  }));
  if (!filaments.every(isPrintFilament)) {
    toastError("请填写耗材名称和有效的成本、打印定价");
    return;
  }
  if (new Set(filaments.map((item) => item.name.toLowerCase())).size !== filaments.length) {
    toastError("耗材名称不能重复");
    return;
  }
  emit("save", filaments, rate);
}
</script>

<style lang="scss" scoped>
.filament-popup {
  :deep(.el-input__wrapper) {
    min-height: 40px;
    padding: 0 12px;
    border-radius: 11px;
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
    height: 40px;
    line-height: 40px;
  }

  :deep(.el-input-number.is-without-controls .el-input__wrapper) {
    padding: 0 10px;
  }

  :deep(.el-input__inner),
  :deep(.el-input-number .el-input__inner) {
    font-size: 14px;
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
}

.form-section-head {
  margin: 18px 0 10px;
}

.filament-list {
  display: grid;
  gap: 10px;
}

.filament-card {
  padding: 12px;
  border-radius: 16px;
  background: var(--surface-soft);
}

.filament-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.filament-name-input {
  flex: 1;
  min-width: 0;

  :deep(.el-input__inner) {
    font-size: 15px;
    font-weight: 700;
  }
}

.filament-tag {
  flex: 0 0 auto;
  padding: 4px 9px;
  border-radius: 999px;
  background: var(--header-icon-bg);
  color: var(--accent-strong);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
}

.filament-delete {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 38px;
  height: 38px;
  border: 0;
  border-radius: 11px;
  background: var(--danger-bg);
  color: var(--danger-text);
  font-size: 16px;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 0.15s ease, filter 0.15s ease;

  &:active {
    transform: scale(0.94);
    filter: brightness(0.95);
  }
}

.filament-prices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 10px;
}

.price-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  margin-bottom: 6px;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;

  small {
    color: var(--text-subtle);
    font-size: 11px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
}

.price-auto {
  color: var(--text-muted);
}

.price-reset {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent-strong);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  touch-action: manipulation;

  &:active {
    opacity: 0.7;
  }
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
</style>
