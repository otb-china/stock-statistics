<template>
  <p v-if="!groups.length" class="material-empty">
    还没有备料，点右上角「＋」添加
  </p>

  <div v-for="group in openGroups" :key="group.key" class="material-group">
    <div class="material-list">
      <SwipeRow
        v-for="item in group.items"
        :key="item.id"
        :label="item.name"
        :actions="rowActions(item)"
      >
        <div class="material-item" :class="'is-' + group.key">
          <button class="material-main" type="button" :aria-label="'编辑' + item.name" @click="emit('edit', item)">
            <span class="material-title">
              <b>{{ item.name }}</b>
              <span v-if="item.unitCost !== undefined" class="material-cost">{{ formatMoney(item.unitCost) }}</span>
            </span>
            <small class="material-related">{{ relatedSummary(item.id) }}</small>
          </button>
          <span v-if="!item.untracked" class="material-stock">
            <strong>{{ item.num }}</strong>
            <small>{{ group.title }}</small>
          </span>
          <button v-if="!item.untracked" class="material-restock" type="button" :aria-label="'为' + item.name + '补货'" @click="emit('restock', item)">补货</button>
        </div>
      </SwipeRow>
    </div>
  </div>

  <details v-if="foldedGroups.length" class="material-group" @toggle="onFoldedToggle">
    <summary class="material-group-summary">
      <span class="summary-label">
        其他备料
        <em class="summary-count">{{ foldedCount }}</em>
      </span>
      <el-icon class="summary-arrow"><ArrowDown /></el-icon>
    </summary>
    <el-input
      v-if="foldedCount > 6 || foldedSearch"
      v-model="foldedSearch"
      class="folded-search"
      placeholder="搜索备料名称"
      aria-label="搜索其他备料"
      :prefix-icon="Search"
      clearable
    />
    <section v-for="group in filteredFoldedGroups" :key="group.key" class="material-subgroup">
      <h4 class="material-subgroup-title">
        <i class="group-dot" :class="'dot-' + group.key"></i>{{ group.title }} · {{ group.items.length }}
      </h4>
      <div class="material-list">
        <SwipeRow
          v-for="item in group.items"
          :key="item.id"
          :label="item.name"
          :actions="rowActions(item)"
        >
          <div class="material-item" :class="'is-' + group.key">
            <button class="material-main" type="button" :aria-label="'编辑' + item.name" @click="emit('edit', item)">
              <span class="material-title">
                <b>{{ item.name }}</b>
                <span v-if="item.unitCost !== undefined" class="material-cost">{{ formatMoney(item.unitCost) }}</span>
              </span>
              <small class="material-related">{{ relatedSummary(item.id) }}</small>
            </button>
            <span v-if="!item.untracked" class="material-stock">
              <strong>{{ item.num }}</strong>
              <small>库存</small>
            </span>
            <button v-if="!item.untracked" class="material-restock" type="button" :aria-label="'为' + item.name + '补货'" @click="emit('restock', item)">补货</button>
          </div>
        </SwipeRow>
      </div>
    </section>
    <p v-if="!filteredFoldedGroups.length" class="folded-empty">没有匹配的备料</p>
  </details>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { ArrowDown, Delete, Search, Tickets } from "@element-plus/icons-vue";
import SwipeRow from "@/components/SwipeRow.vue";
import { formatMoney } from "@/utils/stockData";
import type { Material, MaterialGroupKey } from "@/types/stock";

const GROUPS = [
  { key: "danger", title: "缺货", folded: false },
  { key: "warning", title: "预警", folded: false },
  { key: "safe", title: "库存正常", folded: true },
  { key: "untracked", title: "不记库存", folded: true },
  { key: "unlinked", title: "未关联货品", folded: true },
] as const satisfies { key: MaterialGroupKey; title: string; folded: boolean }[];

const props = defineProps<{
  materials: Material[];
  groupKey: (item: Material) => MaterialGroupKey;
  relatedSummary: (materialId: string) => string;
}>();

const emit = defineEmits<{
  edit: [item: Material];
  remove: [id: string];
  restock: [item: Material];
  history: [item: Material];
}>();

const foldedSearch = ref("");

const groups = computed(() => {
  const visible = [...props.materials]
    .sort((a, b) => a.name.localeCompare(b.name));
  return GROUPS
    .map((group) => ({ ...group, items: visible.filter((item) => props.groupKey(item) === group.key) }))
    .filter((group) => group.items.length);
});
const openGroups = computed(() => groups.value.filter((group) => !group.folded));
const foldedGroups = computed(() => groups.value.filter((group) => group.folded));
const foldedCount = computed(() => foldedGroups.value.reduce((sum, group) => sum + group.items.length, 0));

const filteredFoldedGroups = computed(() => {
  const query = foldedSearch.value.trim().toLowerCase();
  if (!query) return foldedGroups.value;
  return foldedGroups.value
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.name.toLowerCase().includes(query)),
    }))
    .filter((group) => group.items.length);
});

function onFoldedToggle(event: Event) {
  if (!(event.target as HTMLDetailsElement).open) foldedSearch.value = "";
}

function rowActions(item: Material) {
  return [
    ...(item.untracked ? [] : [{ name: "流水", icon: Tickets, callback: () => emit("history", item) }]),
    { name: "删除", icon: Delete, tone: "danger" as const, callback: () => emit("remove", item.id) },
  ];
}
</script>

<style lang="scss" scoped>
.material-group + .material-group {
  margin-top: 10px;
}

.material-group-summary {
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

.material-group + .material-group .material-group-summary {
  padding-top: 12px;
  border-top: 1px solid var(--divider);
}

.material-group-summary::-webkit-details-marker {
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

details[open] .material-group-summary {
  margin-bottom: 8px;
}

.folded-search {
  margin-bottom: 10px;

  :deep(.el-input__wrapper) {
    min-height: 38px;
    padding: 0 12px;
    border-radius: 11px;
    background: var(--field-bg);
    box-shadow: 0 0 0 1px transparent inset;
    transition: box-shadow 0.15s ease, background-color 0.15s ease;
  }

  :deep(.el-input__wrapper.is-focus) {
    background: var(--surface);
    box-shadow: 0 0 0 1.5px var(--accent) inset, 0 0 0 3px var(--accent-ring);
  }

  :deep(.el-input__inner) {
    color: var(--text-strong);
    font-size: 13px;
  }

  :deep(.el-input__prefix) {
    color: var(--text-subtle);
  }
}

.folded-empty {
  margin: 0;
  padding: 16px 0 8px;
  color: var(--text-muted);
  font-size: 12px;
  text-align: center;
}

.group-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: 8px;
  border-radius: 50%;
  vertical-align: middle;
}

.dot-safe {
  background: var(--accent);
}

.dot-unlinked {
  background: var(--text-subtle);
}

.dot-untracked {
  box-sizing: border-box;
  border: 1.5px solid var(--text-subtle);
}

.summary-arrow {
  color: var(--text-subtle);
  transition: transform 0.2s ease;
}

details[open] .summary-arrow {
  transform: rotate(180deg);
}

.material-subgroup {
  margin-bottom: 4px;
}

.material-subgroup + .material-subgroup {
  margin-top: 14px;
}

.material-subgroup-title {
  margin: 2px 4px 8px;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
}

.material-list {
  display: grid;
  gap: 8px;
}

.material-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 58px;
  padding: 8px 10px 8px 14px;
  border-radius: 14px;
  background: var(--surface-soft);
}

.material-item.is-danger {
  background: var(--danger-bg);
}

@supports (background: color-mix(in srgb, red 50%, white)) {
  .material-item.is-warning {
    background: color-mix(in srgb, var(--warning-bg) 36%, var(--surface-soft));
  }
}

.material-main {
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

.material-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.material-title b {
  overflow: hidden;
  color: var(--text-strong);
  font-size: 15px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.is-warning .material-stock strong,
.is-warning .material-stock small {
  color: var(--warning-text);
}

.is-danger .material-stock strong,
.is-danger .material-stock small {
  color: var(--danger-text);
}

.is-warning .material-stock small,
.is-danger .material-stock small {
  font-weight: 600;
}

.material-related {
  overflow: hidden;
  color: var(--text-subtle);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.material-cost {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(32, 55, 71, 0.06);
  color: var(--text-main);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
}

.material-stock {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
  min-width: 32px;
  line-height: 1.1;
}

.material-stock strong {
  color: var(--accent-strong);
  font-size: 18px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.material-stock small {
  margin-top: 2px;
  color: var(--text-muted);
  font-size: 11px;
}

.material-restock {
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
}

.is-warning .material-restock {
  background: var(--surface);
  color: var(--warning-text);
  box-shadow: 0 0 0 1px rgba(175, 119, 13, 0.3) inset;
}

.is-danger .material-restock {
  background: var(--danger-text);
  color: #ffffff;
  box-shadow: none;
}

.material-restock:active {
  transform: scale(0.95);
}

.material-empty {
  margin: 0;
  padding: 10px 0;
  color: var(--text-muted);
  font-size: 12px;
  text-align: center;
}
</style>
