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
            <small class="material-related">
              <template v-if="item.printing">{{ item.printing.grams }} g/份 · </template>{{ relatedSummary(item.id) }}
            </small>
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

  <div v-if="foldedGroups.length" class="material-group" :class="{ 'is-open': foldedOpen }">
    <button
      class="material-group-summary"
      type="button"
      :aria-expanded="foldedOpen"
      @click="foldedOpen = !foldedOpen"
    >
      <span class="summary-label">
        其他备料
        <em class="summary-count">{{ foldedCount }}</em>
      </span>
      <el-icon class="summary-arrow"><ArrowDown /></el-icon>
    </button>
    <div v-if="foldedOpen" ref="foldedBodyRef" class="folded-body">
      <nav
        v-if="foldedGroups.length > 1"
        ref="anchorNavRef"
        class="folded-anchors"
        :class="{ 'is-stuck': isAnchorStuck }"
        aria-label="备料分组跳转"
      >
        <div ref="anchorTrackRef" class="folded-anchors-track">
          <button
            v-for="group in foldedGroups"
            :key="group.key"
            :ref="(el) => setAnchorBtnRef(group.key, el)"
            class="anchor-chip"
            :class="{ active: activeAnchor === group.key }"
            type="button"
            :aria-current="activeAnchor === group.key ? 'location' : undefined"
            @click="scrollToGroup(group.key)"
          >
            <span>{{ group.title }}</span>
            <em>{{ group.items.length }}</em>
          </button>
        </div>
      </nav>
      <section
        v-for="group in foldedGroups"
        :key="group.key"
        :ref="(el) => setSubgroupRef(group.key, el)"
        class="material-subgroup"
      >
        <h4 class="material-subgroup-title">
          <span class="subgroup-title-main">
            <i class="group-dot" :class="'dot-' + group.key"></i>{{ group.title }}
          </span>
          <span class="subgroup-title-count">{{ group.items.length }} 种</span>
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
                <small class="material-related">
                  <template v-if="item.printing">{{ item.printing.grams }} g/份 · </template>{{ relatedSummary(item.id) }}
                </small>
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
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onUnmounted, ref, watch, type ComponentPublicInstance } from "vue";
import { ArrowDown, Delete, Tickets } from "@element-plus/icons-vue";
import SwipeRow from "@/components/SwipeRow.vue";
import { formatMoney } from "@/utils/stockData";
import type { Material, MaterialGroupKey } from "@/types/stock";

const GROUPS = [
  { key: "danger", title: "缺货", folded: false },
  { key: "warning", title: "预警", folded: false },
  { key: "safe", title: "库存正常", folded: true },
  { key: "printing", title: "打印耗材", folded: true },
  { key: "untracked", title: "不记库存", folded: true },
  { key: "unlinked", title: "未关联货品", folded: true },
] as const satisfies { key: MaterialGroupKey; title: string; folded: boolean }[];

type FoldedGroupKey = Extract<(typeof GROUPS)[number], { folded: true }>["key"];

const props = defineProps<{
  materials: Material[];
  groupKey: (item: Material) => MaterialGroupKey;
  remainingProduction: (item: Material) => number;
  relatedSummary: (materialId: string) => string;
}>();

const emit = defineEmits<{
  edit: [item: Material];
  remove: [id: string];
  restock: [item: Material];
  history: [item: Material];
}>();

const foldedOpen = ref(false);
const foldedBodyRef = ref<HTMLElement | null>(null);
const anchorNavRef = ref<HTMLElement | null>(null);
const anchorTrackRef = ref<HTMLElement | null>(null);
const activeAnchor = ref<FoldedGroupKey | null>(null);
const isAnchorStuck = ref(false);

const subgroupRefs = new Map<FoldedGroupKey, HTMLElement>();
const anchorBtnRefs = new Map<FoldedGroupKey, HTMLButtonElement>();

let scrollListening = false;
let programmaticScroll = false;
let scrollLockTimer: number | undefined;
let scrollRaf = 0;

const groups = computed(() => {
  const rows = props.materials.map((item) => ({
    item,
    groupKey: props.groupKey(item),
    remaining: props.remainingProduction(item),
  }));
  return GROUPS
    .map((group) => {
      const members = rows.filter((row) => row.groupKey === group.key);
      const tracksStock = group.key !== "printing" && group.key !== "untracked";
      members.sort((a, b) => {
        if (tracksStock) {
          const difference = a.remaining - b.remaining || a.item.num - b.item.num;
          if (difference) return difference;
        }
        return a.item.name.localeCompare(b.item.name);
      });
      return { ...group, items: members.map(({ item }) => item) };
    })
    .filter((group) => group.items.length);
});
const openGroups = computed(() => groups.value.filter((group) => !group.folded));
const foldedGroups = computed(() => groups.value.filter((group) => group.folded));
const foldedCount = computed(() => foldedGroups.value.reduce((sum, group) => sum + group.items.length, 0));

function setSubgroupRef(key: FoldedGroupKey, el: Element | ComponentPublicInstance | null) {
  if (el instanceof HTMLElement) subgroupRefs.set(key, el);
  else subgroupRefs.delete(key);
}

function setAnchorBtnRef(key: FoldedGroupKey, el: Element | ComponentPublicInstance | null) {
  if (el instanceof HTMLButtonElement) anchorBtnRefs.set(key, el);
  else anchorBtnRefs.delete(key);
}

function getHeaderBottom() {
  const header = document.querySelector(".page-header");
  return header ? header.getBoundingClientRect().bottom : 68;
}

function getStickyBottomOffset() {
  return getHeaderBottom() + (anchorNavRef.value?.offsetHeight ?? 0);
}

function updateStickyState() {
  const nav = anchorNavRef.value;
  const body = foldedBodyRef.value;
  if (!nav || !body) {
    isAnchorStuck.value = false;
    return;
  }
  const stickyTop = getHeaderBottom();
  const navRect = nav.getBoundingClientRect();
  const bodyRect = body.getBoundingClientRect();
  isAnchorStuck.value = bodyRect.top < stickyTop - 1 && navRect.top <= stickyTop + 1 && navRect.bottom > stickyTop;
}

function updateActiveFromScroll() {
  const list = foldedGroups.value;
  if (!list.length) {
    activeAnchor.value = null;
    return;
  }
  const threshold = getStickyBottomOffset() + 12;
  let current: FoldedGroupKey = list[0].key;
  for (const group of list) {
    const el = subgroupRefs.get(group.key);
    if (el && el.getBoundingClientRect().top <= threshold) {
      current = group.key;
    }
  }
  activeAnchor.value = current;
}

function scrollChipIntoView(key: FoldedGroupKey) {
  const track = anchorTrackRef.value;
  const btn = anchorBtnRefs.get(key);
  if (!track || !btn) return;
  const targetLeft = btn.offsetLeft - (track.clientWidth - btn.offsetWidth) / 2;
  track.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
}

function scrollToGroup(key: FoldedGroupKey) {
  activeAnchor.value = key;
  const el = subgroupRefs.get(key);
  if (!el) return;
  programmaticScroll = true;
  window.clearTimeout(scrollLockTimer);
  scrollLockTimer = window.setTimeout(() => {
    programmaticScroll = false;
  }, 650);
  const targetTop = el.getBoundingClientRect().top + window.scrollY - getStickyBottomOffset() - 4;
  window.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
}

function cancelProgrammaticLock() {
  if (!programmaticScroll) return;
  programmaticScroll = false;
  window.clearTimeout(scrollLockTimer);
}

function onWindowScroll() {
  if (programmaticScroll) {
    window.clearTimeout(scrollLockTimer);
    scrollLockTimer = window.setTimeout(() => {
      programmaticScroll = false;
    }, 120);
  }
  if (scrollRaf) return;
  scrollRaf = window.requestAnimationFrame(() => {
    scrollRaf = 0;
    updateStickyState();
    if (!programmaticScroll) updateActiveFromScroll();
  });
}

function syncScrollListeners(active: boolean) {
  if (active === scrollListening) return;
  scrollListening = active;
  if (active) {
    window.addEventListener("scroll", onWindowScroll, { passive: true });
    window.addEventListener("resize", onWindowScroll, { passive: true });
    window.addEventListener("wheel", cancelProgrammaticLock, { passive: true });
    window.addEventListener("touchstart", cancelProgrammaticLock, { passive: true });
  } else {
    window.removeEventListener("scroll", onWindowScroll);
    window.removeEventListener("resize", onWindowScroll);
    window.removeEventListener("wheel", cancelProgrammaticLock);
    window.removeEventListener("touchstart", cancelProgrammaticLock);
    if (scrollRaf) {
      window.cancelAnimationFrame(scrollRaf);
      scrollRaf = 0;
    }
    cancelProgrammaticLock();
    isAnchorStuck.value = false;
  }
}

watch(
  [foldedOpen, () => foldedGroups.value.map((group) => group.key).join(",")],
  async ([open]) => {
    const keys = foldedGroups.value.map((group) => group.key);
    if (!keys.length) {
      foldedOpen.value = false;
      activeAnchor.value = null;
      syncScrollListeners(false);
      return;
    }
    if (!activeAnchor.value || !keys.includes(activeAnchor.value)) {
      activeAnchor.value = keys[0];
    }
    const needTracking = open && keys.length > 1;
    syncScrollListeners(needTracking);
    if (needTracking) {
      await nextTick();
      updateStickyState();
      updateActiveFromScroll();
    }
  },
  { immediate: true },
);

watch(activeAnchor, (key) => {
  if (key && foldedOpen.value) scrollChipIntoView(key);
});

onUnmounted(() => {
  syncScrollListeners(false);
});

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
  width: 100%;
  padding: 8px 4px 4px;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.material-group + .material-group .material-group-summary {
  padding-top: 12px;
  border-top: 1px solid var(--divider);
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

.material-group.is-open .material-group-summary {
  margin-bottom: 4px;
}

.folded-body {
  position: relative;
}

.folded-anchors {
  position: sticky;
  top: var(--page-header-height, calc(68px + env(safe-area-inset-top)));
  z-index: 10;
  margin: 0 0 8px;
  padding: 8px 0 10px;
  background: var(--surface);
  transition: box-shadow 0.2s ease;

  &.is-stuck {
    box-shadow: 0 1px 0 var(--divider), 0 6px 14px -8px rgba(20, 40, 60, 0.14);
  }
}

.folded-anchors-track {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  border-radius: 999px;
  overflow-x: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.anchor-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  padding: 7px 14px;
  border: 0;
  border-radius: 999px;
  background: var(--surface-muted);
  color: var(--text-main);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  transition: background-color 0.2s ease, color 0.2s ease, transform 0.15s ease;

  em {
    color: var(--text-muted);
    font-size: 12px;
    font-style: normal;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  &:active {
    transform: scale(0.96);
  }

  &.active {
    background: var(--accent);
    color: #ffffff;

    em {
      color: rgba(255, 255, 255, 0.82);
    }
  }
}

.group-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.dot-safe {
  background: var(--accent);
}

.dot-printing {
  box-sizing: border-box;
  border: 2px solid var(--accent);
  background: var(--header-icon-bg);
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

.material-group.is-open .summary-arrow {
  transform: rotate(180deg);
}

.material-subgroup {
  margin-bottom: 4px;
  scroll-margin-top: calc(var(--page-header-height, calc(68px + env(safe-area-inset-top))) + 54px);
}

.material-subgroup + .material-subgroup {
  margin-top: 14px;
}

.material-subgroup-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 4px 4px 8px;
  color: var(--text-main);
  font-size: 13px;
  font-weight: 600;
}

.subgroup-title-main {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.subgroup-title-count {
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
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
