<template>
  <div class="home-page" :style="themeStyle">
    <header class="page-header" :class="{ scrolled: isScrolled }">
      <div class="brand">
        <img class="brand-logo" src="@/assets/logo.svg" alt="" />
        <div>
          <h1>备料统计</h1>
          <p>{{ todayText }}</p>
        </div>
      </div>
      <div class="header-actions">
        <button v-if="showScrollTop" class="header-icon" type="button" aria-label="返回顶部" @click="scrollToTop">
          <el-icon><Top /></el-icon>
        </button>
        <button class="header-icon" type="button" aria-label="更多操作" @click="settingsPopup = true">
          <el-icon><Setting /></el-icon>
        </button>
      </div>
    </header>

    <main class="page-main">
      <section class="stats-card" aria-label="收入统计">
        <div class="stats-top">
          <span class="stats-month">{{ currentMonthLabel }}</span>
          <span class="stats-orders">共 {{ orderInfo.data.length }} 单</span>
        </div>
        <div class="stats-main">
          <div class="stats-primary">
            <span class="stats-label">本月净收入</span>
            <strong class="stats-value">{{ currentMonthNetDisplay.sign }}<small>¥</small>{{ currentMonthNetDisplay.amount }}</strong>
            <div v-if="currentMonthTotals.hasPrintIncome" class="stats-breakdown">
              <span class="stats-breakdown-item">
                <em>订单</em>
                <b>{{ formatMoney(currentMonthTotals.orderIncome) }}</b>
              </span>
              <i class="stats-breakdown-sep" aria-hidden="true"></i>
              <span class="stats-breakdown-item">
                <em>耗材</em>
                <b>{{ formatMoney(currentMonthTotals.printIncome) }}</b>
              </span>
            </div>
          </div>
          <div class="stats-secondary">
            <span class="stats-label">本月流水</span>
            <strong><small>¥</small>{{ formatMoney(currentMonthTotals.revenue, "") }}</strong>
          </div>
        </div>
        <div class="stats-foot">
          <div class="stats-foot-primary">
            <span class="stats-foot-label">累计净收入</span>
            <strong class="stats-foot-value">{{ formatMoney(orderTotals.netIncome) }}</strong>
            <div v-if="orderTotals.hasPrintIncome" class="stats-breakdown is-compact">
              <span class="stats-breakdown-item">
                <em>订单</em>
                <b>{{ formatMoney(orderTotals.orderIncome) }}</b>
              </span>
              <i class="stats-breakdown-sep" aria-hidden="true"></i>
              <span class="stats-breakdown-item">
                <em>耗材</em>
                <b>{{ formatMoney(orderTotals.printIncome) }}</b>
              </span>
            </div>
          </div>
          <div class="stats-foot-secondary">
            <span class="stats-foot-label">累计流水</span>
            <strong class="stats-foot-value">{{ formatMoney(orderTotals.revenue) }}</strong>
          </div>
        </div>
        <span class="stats-deco" aria-hidden="true"></span>
      </section>

      <section class="block" aria-labelledby="materials-title">
        <header class="block-head">
          <div class="block-title">
            <span class="block-icon materials"><el-icon><Box /></el-icon></span>
            <span class="block-text">
              <h2 id="materials-title">备料</h2>
              <small>
                <template v-if="data.length">
                  {{ materialsSummary.totalKinds }} 种
                  <template v-if="warningMaterials.length">
                    · <b :class="materialsSummary.dangerKinds ? 'is-danger' : 'is-warning'">{{ materialsSummary.footerText }}</b>
                  </template>
                  <template v-else> · 库存充足</template>
                </template>
                <template v-else>暂无备料</template>
              </small>
            </span>
          </div>
          <button class="block-add" type="button" aria-label="新增备料" @click="openMaterialEditor()">
            <el-icon><Plus /></el-icon>
          </button>
        </header>

        <MaterialList
          :materials="data"
          :group-key="materialGroupKey"
          :remaining-production="remainingProductionForMaterial"
          :related-summary="materialRelatedSummary"
          @edit="openMaterialEditor"
          @remove="removeMaterial"
          @restock="openRestock"
          @history="openStockHistory"
        />
      </section>

      <section class="block" aria-labelledby="products-title">
        <header class="block-head">
          <div class="block-title">
            <span class="block-icon products"><el-icon><Goods /></el-icon></span>
            <span class="block-text">
              <h2 id="products-title">货品</h2>
              <small>{{ activeProductsCount }} 款在售<template v-if="products.length > activeProductsCount"> · {{ products.length - activeProductsCount }} 款停产</template></small>
            </span>
          </div>
          <button class="block-add" type="button" aria-label="新增货品" @click="openProductEditor()">
            <el-icon><Plus /></el-icon>
          </button>
        </header>

        <ProductList
          :products="productsList"
          :materials="data"
          :craftable-count-for-product="craftableCountForProduct"
          :print-profit-for-recipe="printProfitForRecipe"
          @edit="openProductEditor"
          @order="openCreateOrder"
          @toggle-status="toggleProductStatus"
          @remove="removeProduct"
        />
      </section>

      <section class="block" aria-labelledby="orders-title">
        <header class="block-head">
          <div class="block-title">
            <span class="block-icon orders"><el-icon><Tickets /></el-icon></span>
            <span class="block-text">
              <h2 id="orders-title">订单</h2>
              <small>
                <template v-if="orderInfo.checkedMonth">筛选出 {{ OrderData.length }} 单</template>
                <template v-else>共 {{ orderInfo.data.length }} 单</template>
              </small>
            </span>
          </div>
          <button class="block-add" type="button" aria-label="记单" @click="openCreateOrder()">
            <el-icon><Plus /></el-icon>
          </button>
        </header>

        <div class="month-filter" v-if="orderInfo.monthData.length">
          <button
            class="month-chip"
            :class="{ active: !orderInfo.checkedMonth }"
            :aria-pressed="!orderInfo.checkedMonth"
            type="button"
            @click="monthChange('')"
          >
            <span>全部</span>
            <strong>{{ formatMoney(orderTotals.netIncome) }}</strong>
          </button>
          <button
            v-for="item in orderInfo.monthData"
            :key="item.month"
            class="month-chip"
            :class="{ active: orderInfo.checkedMonth === item.month }"
            :aria-pressed="orderInfo.checkedMonth === item.month"
            type="button"
            @click="monthChange(item.month)"
          >
            <span>{{ formatMonth(item.month) }}</span>
            <strong>{{ formatMoney(item.netIncome) }}</strong>
          </button>
        </div>

        <template v-if="OrderData.length">
          <div class="order-list">
            <SwipeRow
              v-for="row in visibleOrderRows"
              :key="row.order.id"
              class="order-swipe"
              :label="row.order.title + '订单'"
              :actions="[{ name: '删除', icon: Delete, tone: 'danger', callback: () => del(row.order) }]"
              swipe-to-trigger
            >
              <button class="order-edit" type="button" @click="beforeUpd(row.order)">
                <span class="order-main">
                  <span class="order-date-badge" :class="{ 'is-today': row.date.isToday }" aria-hidden="true">
                    <small>{{ row.date.month }}</small>
                    <b>{{ row.date.day }}</b>
                  </span>
                  <span class="order-info">
                    <strong>{{ row.order.title }}</strong>
                    <small>{{ row.date.label }} · {{ row.order.quantity }} 件 · 实收 {{ formatMoney(row.order.value) }}</small>
                  </span>
                  <span class="order-amount">
                    <strong :class="'is-' + row.income.tone">{{ row.income.text }}</strong>
                    <small>净收入</small>
                  </span>
                </span>
                <span v-if="row.income.breakdown?.printIncome" class="order-breakdown">
                  <span class="order-breakdown-item" :class="{ 'is-loss': row.income.breakdown.orderIncome < 0 }">
                    <em>订单</em>
                    <b>{{ formatMoney(row.income.breakdown.orderIncome / 100) }}</b>
                  </span>
                  <i class="order-breakdown-sep" aria-hidden="true"></i>
                  <span class="order-breakdown-item" :class="{ 'is-loss': row.income.breakdown.printIncome < 0 }">
                    <em>耗材</em>
                    <b>{{ formatMoney(row.income.breakdown.printIncome / 100) }}</b>
                  </span>
                </span>
              </button>
            </SwipeRow>
          </div>
          <div v-if="OrderData.length > ORDER_PAGE_SIZE" class="order-more-bar">
            <button
              v-if="remainingOrderCount > 0"
              class="order-more-btn"
              type="button"
              @click="orderVisibleCount += ORDER_PAGE_STEP"
            >
              展开更多（剩余 {{ remainingOrderCount }} 单）
            </button>
            <button
              v-if="orderVisibleCount > ORDER_PAGE_SIZE"
              class="order-more-btn is-collapse"
              type="button"
              @click="orderVisibleCount = ORDER_PAGE_SIZE"
            >
              收起
            </button>
          </div>
        </template>

        <div v-else class="orders-empty">
          <span class="orders-empty-icon"><el-icon><Tickets /></el-icon></span>
          <strong>{{ orderInfo.checkedMonth ? "没有匹配的订单" : "还没有订单记录" }}</strong>
          <span v-if="!orderInfo.data.length">
            {{
              !data.length
                ? "先配置备料，再配置货品，之后就可以记录订单。"
                : (products.length ? "记单后，这里会按月份汇总收入。" : "先配置货品，再开始记录订单。")
            }}
          </span>
          <button v-if="!orderInfo.data.length" class="ghost-btn" type="button" @click="openImportExport">导入备份</button>
        </div>
      </section>
    </main>

    <MaterialEditorPopup
      v-model:show="materialEditor.show"
      :type="materialEditor.type"
      :form="materialEditor.form"
      :products="activeProducts"
      :product-links="materialEditor.productLinks"
      :print-filaments="printFilaments"
      :print-price-multiplier="printPriceMultiplier"
      @configure-printing="openPrintFilamentConfig"
      @select-products="setMaterialLinkedProducts"
      @submit="submitMaterialEditor"
      @history="openStockHistory"
    />

    <van-popup v-model:show="restock.show" position="bottom" round destroy-on-close>
      <form v-if="restockMaterial" class="popup-body restock-popup" @submit.prevent="submitRestock">
        <div class="popup-head">
          <div class="popup-title">
            <span class="popup-icon"><el-icon><Plus /></el-icon></span>
            <div>
              <h3>补库存</h3>
              <p>{{ restockMaterial.name }}</p>
            </div>
          </div>
        </div>

        <section class="restock-preview" aria-label="补货库存预览" aria-live="polite">
          <div class="restock-preview-head">
            <span>库存预览</span>
            <small v-if="restockTotal !== null" class="restock-delta">+{{ restock.quantity }}</small>
            <small v-else>输入数量后实时更新</small>
          </div>
          <div class="restock-preview-cols">
            <div class="restock-metric">
              <span>当前库存</span>
              <strong>{{ restockMaterial.num }}</strong>
            </div>
            <el-icon class="restock-arrow" :class="{ ready: restockTotal !== null }"><Right /></el-icon>
            <div class="restock-metric" :class="{ ready: restockTotal !== null }">
              <span>补货后</span>
              <strong>{{ restockTotal ?? restockMaterial.num }}</strong>
            </div>
          </div>
        </section>

        <section class="restock-card">
          <div class="form-field">
            <span class="form-label">本次补货数量</span>
            <el-input-number id="restock-quantity" v-model="restock.quantity" :min="0" aria-label="本次补货数量" />
            <div class="restock-steps">
              <button v-for="step in [2, 5, 10]" :key="step" type="button" @click="restock.quantity = (restock.quantity || 0) + step">+{{ step }}</button>
            </div>
          </div>
        </section>

        <div class="popup-footer">
          <el-button class="submit-button" type="primary" native-type="submit" :disabled="restockTotal === null">
            {{ restockTotal !== null ? `确认补库存（+${restock.quantity}）` : "确认补库存" }}
          </el-button>
        </div>
      </form>
    </van-popup>

    <StockHistoryPopup
      v-model:show="history.show"
      :name="historyMaterial?.name ?? ''"
      :balance="historyMaterial?.num ?? 0"
      :movements="historyMovements"
    />

    <ProductEditorPopup
      v-model:show="productEditor.show"
      :type="productEditor.type"
      :form="productEditor.form"
      :craftable-count="craftableCountForProduct(productEditor.form)"
      :limiting-materials="limitingMaterials(productEditor.form)"
      :shared-materials="sharedMaterials(productEditor.form)"
      :materials="data"
      :print-profit-for-recipe="printProfitForRecipe"
      @set-recipe-materials="setRecipeMaterials"
      @remove-recipe="removeRecipeItem"
      @submit="submitProductEditor"
    />

    <SettingsPopup
      v-model:show="settingsPopup"
      :theme-options="themeOptions"
      :current-theme="currentTheme"
      :print-filament-summary="printFilamentSummary"
      :last-export="lastExport"
      :recovery-summary="recoverySummary"
      @configure-printing="openPrintFilamentConfig"
      @set-theme="setTheme"
      @export="exportAllData"
      @open-import="openImportExport"
      @reset="resetAllData"
      @restore="restoreRecovery"
    />

    <PrintFilamentPopup
      v-model:show="printFilamentConfigShow"
      :filaments="printFilaments"
      :multiplier="printPriceMultiplier"
      :used-filament-ids="usedFilamentIds"
      @save="savePrintFilaments"
    />

    <ImportDataPopup
      v-model:show="importShow"
      :summary="importExportSummary"
      :file-name="importInfo.fileName"
      :preview="importPreview"
      :error="importInfo.error"
      @file-loaded="onImportFileLoaded"
      @file-error="onImportFileError"
      @import="importData"
    />

    <OrderEditorPopup
      v-model:show="orderInfo.show"
      v-model:calculation="calculation"
      :type="orderInfo.type"
      :form="orderInfo.form"
      :show-product-picker="orderInfo.showProductPicker"
      :requires-manual-cost="requiresManualCost"
      :products="activeOrderProducts"
      :can-sync-calculation="canSyncCalculation"
      :deduction-message="deductionMessage"
      :craftable-count-for-product="craftableCountForProduct"
      @product-change="onProductChange"
      @sync-amounts="syncOrderAmounts"
      @date-change="setOrderDate"
      @quantity-change="setOrderQuantity"
      @value-change="setOrderValue"
      @cost-change="setOrderCost"
      @submit="orderSubmit"
    />
    <van-popup v-model:show="deleteOrderShow" class="confirm-dialog" round destroy-on-close>
      <span class="confirm-dialog-icon danger"><el-icon><Delete /></el-icon></span>
      <h3 class="confirm-dialog-title">删除「{{ deletingOrder?.title ?? "" }}」订单</h3>
      <p class="confirm-dialog-message">{{ deleteOrderDescription }}</p>
      <div class="confirm-dialog-actions" :class="{ stacked: deleteOrderActions.length > 1 }">
        <button
          v-for="(action, index) in deleteOrderActions"
          :key="action.name"
          class="confirm-dialog-button"
          :class="index === 0 ? 'danger' : 'danger-soft'"
          type="button"
          @click="action.callback()"
        >{{ action.name }}</button>
        <button class="confirm-dialog-button" type="button" @click="deleteOrderShow = false">取消</button>
      </div>
    </van-popup>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import SwipeRow from "@/components/SwipeRow.vue";
import StockHistoryPopup from "@/components/StockHistoryPopup.vue";
import { useStockRecords } from "@/composables/useStockRecords";
import { storageKeys } from "@/utils/toolStorage";
import { LStorage, reportSaveError } from "@/utils/localStorage.ts";
import { toastSuccess } from "@/utils/toast";
import { formatMoney, orderIncomeBreakdownCents, recipePrintProfit, summarizeOrders } from "@/utils/stockData";
import ImportDataPopup from "@/components/ImportDataPopup.vue";
import MaterialEditorPopup from "@/components/MaterialEditorPopup.vue";
import MaterialList from "@/components/MaterialList.vue";
import PrintFilamentPopup from "@/components/PrintFilamentPopup.vue";
import OrderEditorPopup from "@/components/OrderEditorPopup.vue";
import ProductEditorPopup from "@/components/ProductEditorPopup.vue";
import ProductList from "@/components/ProductList.vue";
import SettingsPopup from "@/components/SettingsPopup.vue";
import { DEFAULT_THEME, isThemeKey, themeOptions } from "@/config/themes";
import { useBackupActions } from "@/composables/useBackupActions";
import { useMaterialEditor } from "@/composables/useMaterialEditor";
import { useMaterialStatus } from "@/composables/useMaterialStatus";
import { useOrderActions } from "@/composables/useOrderActions";
import { useProductEditor } from "@/composables/useProductEditor";
import type { ThemeKey } from "@/config/themes";
import type {
  Material,
  MaterialGroupKey,
  PrintFilament,
  ProductRecipe,
} from "@/types/stock";
import { Box, Delete, Goods, Plus, Right, Setting, Tickets, Top } from "@element-plus/icons-vue";
import dayjs from "dayjs";

const DATE_FORMAT = "YYYY-MM-DD";
const SCROLL_TOP_THRESHOLD = 240;
const ORDER_PAGE_SIZE = 6;
const ORDER_PAGE_STEP = 15;
const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

const showScrollTop = ref(false);
const isScrolled = ref(false);
const orderVisibleCount = ref(ORDER_PAGE_SIZE);
const currentTheme = ref<ThemeKey>(DEFAULT_THEME);
const stock = useStockRecords();
const data = computed(() => stock.records.value.data.materials);
const products = computed(() => stock.records.value.data.products);
const orders = computed(() => stock.records.value.data.orders);
const history = ref({ show: false, materialId: "" });
const historyMaterial = computed(() => data.value.find((item) => item.id === history.value.materialId));
const historyMovements = computed(() => stock.records.value.data.movements
  .filter((item) => item.materialId === history.value.materialId)
  .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)));

function openStockHistory(item: Material) {
  history.value = { show: true, materialId: item.id };
}
const settingsPopup = ref(false);
const printFilamentConfigShow = ref(false);
const printFilaments = computed(() => stock.records.value.data.printFilaments);
const printPriceMultiplier = computed(() => stock.records.value.data.printPriceMultiplier);
const printFilamentSummary = computed(() => {
  const count = printFilaments.value.length;
  return count
    ? `已配 ${count} 种耗材 · 默认 ×${printPriceMultiplier.value} 倍`
    : "尚未配置耗材，点击添加";
});

function printProfitForRecipe(recipe: ProductRecipe[]) {
  return recipePrintProfit(recipe, data.value, printFilaments.value, printPriceMultiplier.value);
}
const usedFilamentIds = computed(() => new Set(data.value.flatMap((item) =>
  item.printing ? [item.printing.filamentId] : [],
)));

function openPrintFilamentConfig() {
  settingsPopup.value = false;
  printFilamentConfigShow.value = true;
}

async function savePrintFilaments(filaments: PrintFilament[], multiplier: number) {
  if (await stock.commit({ printFilaments: filaments, printPriceMultiplier: multiplier })) {
    toastSuccess("打印耗材配置已保存");
  }
}

const themeStorage = LStorage.new(storageKeys.theme);
const currentThemeOption = computed(() => {
  return themeOptions.find((theme) => theme.key === currentTheme.value) || themeOptions[0];
});
const themeStyle = computed(() => currentThemeOption.value.variables);
watch(themeStyle, (variables) => {
  for (const [name, value] of Object.entries(variables)) {
    document.documentElement.style.setProperty(name, value);
  }
}, { immediate: true });
const setTheme = (theme: ThemeKey) => {
  currentTheme.value = theme;
  void themeStorage.setter(theme).catch(reportSaveError);
};

const {
  activeProducts,
  craftableCountForProduct,
  limitingMaterials,
  sharedMaterials,
  materialGroupKey,
  remainingProductionForMaterial,
  materialRelatedSummary,
} = useMaterialStatus(data, products);

const {
  calculation,
  orderInfo,
  OrderData,
  orderTotals,
  activeOrderProducts,
  requiresManualCost,
  canSyncCalculation,
  deductionMessage,
  deletingOrder,
  deleteOrderShow,
  deleteOrderDescription,
  deleteOrderActions,
  initOrderMonthData,
  monthChange,
  setOrderDate,
  setOrderQuantity,
  setOrderValue,
  setOrderCost,
  onProductChange,
  syncOrderAmounts,
  openCreateOrder,
  orderSubmit,
  beforeUpd,
  del,
} = useOrderActions({
  materials: data,
  printProfitForRecipe,
  products,
  activeProducts,
  orders,
  commit: stock.commit,
  dateFormat: DATE_FORMAT,
  openMaterialEditor: () => openMaterialEditor(),
  openProductEditor: () => openProductEditor(),
});

const {
  importShow,
  importInfo,
  importPreview,
  importExportSummary,
  lastExport,
  recoverySummary,
  openImportExport,
  exportAllData,
  onImportFileLoaded,
  onImportFileError,
  resetAllData,
  restoreRecovery,
  importData,
} = useBackupActions(stock, settingsPopup, () => {
  monthChange("");
  initOrderMonthData();
});

const {
  materialEditor,
  restock,
  restockMaterial,
  restockTotal,
  openRestock,
  submitRestock,
  openMaterialEditor,
  setMaterialLinkedProducts,
  submitMaterialEditor,
  removeMaterial,
} = useMaterialEditor(data, products, printFilaments, printPriceMultiplier, stock.commit);

const {
  productEditor,
  openProductEditor,
  setRecipeMaterials,
  toggleProductStatus,
  removeRecipeItem,
  submitProductEditor,
  removeProduct,
} = useProductEditor(data, products, stock.commit, {
  openMaterialEditor: () => openMaterialEditor(),
});

const productsList = computed(() => {
  return [...products.value].sort((a, b) => craftableCountForProduct(b) - craftableCountForProduct(a));
});

const materialsSummary = computed(() => {
  const statusCount = countMaterialsByGroup();
  const warningKinds = statusCount.warning;
  const dangerKinds = statusCount.danger;
  const footer = [] as string[];
  if (warningKinds > 0) footer.push(`预警 ${warningKinds}`);
  if (dangerKinds > 0) footer.push(`缺货 ${dangerKinds}`);
  return {
    totalKinds: data.value.length,
    dangerKinds,
    footerText: footer.join(" · "),
  };
});

const today = ref(dayjs().startOf("day"));
let dateRefreshTimer: number | undefined;
const currentMonth = computed(() => today.value.format("YYYY-MM"));
const currentMonthTotals = computed(() => orderInfo.value.monthData.find((item) => item.month === currentMonth.value) ?? summarizeOrders([]));
const currentMonthNetDisplay = computed(() => {
  const text = formatMoney(currentMonthTotals.value.netIncome, "");
  const negative = text.startsWith("-");
  return { sign: negative ? "-" : "", amount: negative ? text.slice(1) : text };
});

function refreshToday() {
  const now = dayjs();
  if (!today.value.isSame(now, "day")) today.value = now.startOf("day");
  window.clearTimeout(dateRefreshTimer);
  dateRefreshTimer = window.setTimeout(refreshToday, now.add(1, "day").startOf("day").diff(now));
}

const visibleOrderRows = computed(() => OrderData.value.slice(0, orderVisibleCount.value).map((order) => ({
  order,
  date: orderDateInfo(order.orderDate),
  income: orderIncomeInfo(order),
})));
const remainingOrderCount = computed(() => Math.max(0, OrderData.value.length - visibleOrderRows.value.length));

function orderIncomeInfo(order: Parameters<typeof orderIncomeBreakdownCents>[0]) {
  const breakdown = orderIncomeBreakdownCents(order);
  const cents = breakdown?.netIncome ?? 0;
  const text = breakdown ? (cents > 0 ? "+" : "") + formatMoney(cents / 100) : "—";
  const tone = cents > 0 ? "positive" : cents < 0 ? "loss" : "flat";
  return { text, tone, breakdown };
}

const currentMonthLabel = computed(() => today.value.format("YYYY年M月"));
const activeProductsCount = computed(() => products.value.filter((item) => item.status === "active").length);

function orderDateInfo(date: string) {
  const value = dayjs(date);
  if (!value.isValid()) return { month: "—", day: "—", label: date, isToday: false };
  const isToday = value.isSame(today.value, "day");
  const isYesterday = value.isSame(today.value.subtract(1, "day"), "day");
  const label = isToday
    ? "今天"
    : isYesterday
      ? "昨天"
      : value.isSame(today.value, "year")
        ? WEEKDAYS[value.day()]
        : value.format("YYYY年");
  return {
    month: value.format("M月"),
    day: value.format("DD"),
    label,
    isToday,
  };
}

const todayText = computed(() => today.value.format("M月D日") + " · " + WEEKDAYS[today.value.day()]);

function formatMonth(month: string) {
  const [year, value] = month.split("-");
  return year === today.value.format("YYYY") ? `${Number(value)}月` : `${year}.${value}`;
}

const warningMaterials = computed(() => {
  return data.value.filter((item) => {
    const status = materialGroupKey(item);
    return status === "warning" || status === "danger";
  });
});

function countMaterialsByGroup() {
  return data.value.reduce<Record<MaterialGroupKey, number>>((result, item) => {
    result[materialGroupKey(item)] += 1;
    return result;
  }, {
    danger: 0,
    warning: 0,
    safe: 0,
    printing: 0,
    unlinked: 0,
    untracked: 0,
  });
}

const scrollToTop = () => {
  window.scrollTo({
    top: 0,
    behavior: "smooth",
  });
};

const updateScrollTopVisibility = () => {
  showScrollTop.value = window.scrollY > SCROLL_TOP_THRESHOLD;
  isScrolled.value = window.scrollY > 2;
};

const storedTheme = themeStorage.getter();
currentTheme.value = isThemeKey(storedTheme) ? storedTheme : DEFAULT_THEME;
initOrderMonthData();
watch(() => orderInfo.value.checkedMonth, () => {
  orderVisibleCount.value = ORDER_PAGE_SIZE;
});

onMounted(() => {
  refreshToday();
  document.addEventListener("visibilitychange", refreshToday);
  updateScrollTopVisibility();
  window.addEventListener("scroll", updateScrollTopVisibility, { passive: true });
});

onUnmounted(() => {
  window.clearTimeout(dateRefreshTimer);
  document.removeEventListener("visibilitychange", refreshToday);
  window.removeEventListener("scroll", updateScrollTopVisibility);
});
</script>

<style lang="scss" scoped>
.home-page {
  --page-header-height: calc(68px + env(safe-area-inset-top));
  position: relative;
  min-height: 100vh;
  overflow-x: clip;
  padding-bottom: calc(14px + env(safe-area-inset-bottom));
  background: var(--page-bg);
  color: var(--text-main);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif;
  -webkit-font-smoothing: antialiased;
}

.page-main {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 720px;
  margin: 0 auto;
  padding: calc(var(--page-header-height) + 4px) 14px 0;
}

.page-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  box-sizing: border-box;
  height: var(--page-header-height);
  padding: env(safe-area-inset-top) max(16px, calc(50% - 344px)) 0;
  background: var(--page-bg);
  transition: box-shadow 0.2s ease;
}

.page-header.scrolled {
  box-shadow: 0 1px 0 var(--divider), 0 6px 16px rgba(20, 40, 60, 0.06);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.brand-logo {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  box-shadow: 0 6px 14px rgba(20, 40, 60, 0.14);
}

.brand h1 {
  margin: 0;
  color: var(--text-strong);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1.2;
}

.brand p {
  margin: 2px 0 0;
  color: var(--text-muted);
  font-size: 12px;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.header-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border: 1px solid var(--divider);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text-strong);
  font-size: 17px;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(20, 40, 60, 0.04);
  transition: transform 0.15s ease;
}

.header-icon:active {
  transform: scale(0.94);
}

/* stats */
.stats-card {
  position: relative;
  overflow: hidden;
  padding: 18px 16px 16px;
  border-radius: 24px;
  background: var(--stat-income-bg);
  color: var(--stat-income-text);
  box-shadow: var(--submit-btn-shadow), var(--stat-income-shadow);
}

.stats-top {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
}

.stats-month {
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  font-weight: 600;
}

.stats-orders {
  color: rgba(255, 255, 255, 0.82);
  font-variant-numeric: tabular-nums;
}

.stats-main {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-top: 16px;
}

.stats-primary {
  flex: 1;
  min-width: 0;
}

.stats-label {
  display: block;
  color: rgba(255, 255, 255, 0.78);
  font-size: 12px;
}

.stats-value {
  display: block;
  margin-top: 6px;
  font-size: clamp(32px, 9.5vw, 40px);
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.stats-value small {
  margin-right: 2px;
  font-size: 0.56em;
  font-weight: 700;
  opacity: 0.9;
}

.stats-secondary {
  flex-shrink: 0;
  text-align: right;
}

.stats-secondary strong {
  display: block;
  margin-top: 8px;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.stats-secondary small {
  margin-right: 1px;
  font-size: 0.65em;
  font-weight: 600;
  opacity: 0.88;
}

.stats-breakdown {
  position: relative;
  z-index: 1;
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-top: 10px;
  padding: 5px 10px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.14);
  font-size: 12px;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;

  &.is-compact {
    margin-top: 6px;
    padding: 0;
    border-radius: 0;
    background: transparent;
    font-size: 11px;
  }
}

.stats-breakdown-item {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  white-space: nowrap;

  em {
    color: rgba(255, 255, 255, 0.74);
    font-style: normal;
    font-weight: 500;
  }

  b {
    color: #ffffff;
    font-weight: 600;
  }
}

.stats-breakdown-sep {
  width: 1px;
  height: 10px;
  background: rgba(255, 255, 255, 0.28);
}

.stats-foot {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-top: 16px;
  padding: 12px 14px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.11);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.stats-foot-primary {
  flex: 1;
  min-width: 0;
}

.stats-foot-secondary {
  flex-shrink: 0;
  text-align: right;
}

.stats-foot-label {
  display: block;
  color: rgba(255, 255, 255, 0.74);
  font-size: 11px;
}

.stats-foot-value {
  display: block;
  margin-top: 4px;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

.stats-deco {
  position: absolute;
  top: -60px;
  right: -50px;
  width: 200px;
  height: 200px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0) 70%);
  pointer-events: none;
}

/* blocks */
.block {
  padding: 14px 14px 16px;
  border-radius: 22px;
  background: var(--surface);
  box-shadow: var(--shadow);
}

.block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.block-title {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
}

button.block-title {
  cursor: pointer;
}

.block-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  font-size: 19px;
}

.block-icon.materials {
  background: #e8f1fd;
  color: #2f6fd0;
}

.block-icon.products {
  background: #fdf1e4;
  color: #d9822b;
}

.block-icon.orders {
  background: #e7f6ef;
  color: #23955f;
}

.block-text {
  min-width: 0;
}

.block-text h2 {
  display: flex;
  align-items: center;
  gap: 2px;
  margin: 0;
  color: var(--text-strong);
  font-size: 17px;
  font-weight: 700;
  line-height: 1.25;
}

.block-text small {
  display: block;
  margin-top: 2px;
  overflow: hidden;
  color: var(--text-muted);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.block-text b {
  font-weight: 600;
}

.block-text .is-warning {
  color: var(--warning-text);
}

.block-text .is-danger {
  color: var(--danger-text);
}

.block-add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 12px;
  background: var(--header-icon-bg);
  color: var(--accent-strong);
  font-size: 18px;
  cursor: pointer;
  transition: transform 0.15s ease;
}

.block-add:active {
  transform: scale(0.95);
}

/* orders */
.month-filter {
  display: flex;
  gap: 8px;
  margin: 0 0 10px;
  padding: 0 0 2px;
  border-radius: 12px;
  overflow-x: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.month-filter::-webkit-scrollbar {
  display: none;
}

.month-chip {
  flex: 0 0 auto;
  min-width: 76px;
  padding: 8px 12px;
  border: 0;
  border-radius: 12px;
  background: var(--surface-muted);
  color: var(--text-main);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.month-chip span,
.month-chip strong {
  display: block;
}

.month-chip span {
  color: var(--text-muted);
  font-size: 11px;
}

.month-chip strong {
  margin-top: 2px;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}

.month-chip.active {
  background: var(--accent);
  color: #ffffff;
}

.month-chip.active span {
  color: rgba(255, 255, 255, 0.78);
}

.order-list {
  display: flex;
  flex-direction: column;
}

.order-swipe {
  flex-shrink: 0;
  border-radius: 0;
}

.order-swipe + .order-swipe {
  border-top: 1px solid var(--divider);
}

.order-edit {
  display: flex;
  flex-direction: column;
  width: 100%;
  padding: 11px 2px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.order-main {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 42px;
}

.order-date-badge {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: 11px;
  background: var(--surface-soft);
  line-height: 1.1;

  small {
    color: var(--text-muted);
    font-size: 10px;
    font-weight: 500;
  }

  b {
    margin-top: 2px;
    color: var(--text-strong);
    font-size: 15px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  &.is-today {
    background: var(--header-icon-bg);

    small,
    b {
      color: var(--accent-strong);
    }
  }
}

.order-info {
  flex: 1;
  min-width: 0;
}

.order-info strong {
  display: block;
  overflow: hidden;
  color: var(--text-strong);
  font-size: 15px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.order-info small {
  display: block;
  margin-top: 3px;
  overflow: hidden;
  color: var(--text-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.order-amount {
  flex-shrink: 0;
  text-align: right;
  line-height: 1.2;
}

.order-amount strong {
  display: block;
  color: var(--text-strong);
  font-size: 16px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;

  &.is-positive {
    color: #1f7f54;
  }

  &.is-loss {
    color: var(--danger-text);
  }
}

.order-amount small {
  display: block;
  margin-top: 3px;
  color: var(--text-subtle);
  font-size: 11px;
  font-weight: 500;
}

.order-breakdown {
  display: inline-flex;
  align-items: center;
  align-self: flex-end;
  gap: 8px;
  margin-top: 7px;
  padding: 4px 10px;
  border-radius: 8px;
  background: var(--surface-soft);
  line-height: 1.3;
}

.order-breakdown-item {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  font-size: 11px;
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

.order-breakdown-sep {
  width: 1px;
  height: 10px;
  background: var(--divider);
}

.order-more-bar {
  display: flex;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--divider);
}

.order-more-btn {
  flex: 1;
  height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 11px;
  background: var(--surface-soft);
  color: var(--accent-strong);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  touch-action: manipulation;
  transition: background-color 0.15s ease, transform 0.15s ease;

  &:active {
    background: var(--header-icon-bg);
    transform: scale(0.98);
  }

  &.is-collapse {
    flex: 0 0 auto;
    color: var(--text-muted);

    &:only-child {
      flex: 1;
    }
  }
}

.orders-empty {
  display: grid;
  place-items: center;
  gap: 8px;
  padding: 20px 12px 16px;
  text-align: center;
}

.orders-empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 16px;
  background: var(--header-icon-bg);
  color: var(--accent);
  font-size: 24px;
}

.orders-empty-icon .el-icon {
  font-size: 24px;
}

.orders-empty strong {
  color: var(--text-strong);
  font-size: 15px;
}

.orders-empty span {
  max-width: 260px;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.5;
}

.ghost-btn {
  margin-top: 4px;
  padding: 7px 16px;
  border: 1px solid var(--accent-border);
  border-radius: 999px;
  background: transparent;
  color: var(--accent-strong);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

/* restock popup */
.restock-preview {
  padding: 12px 14px 14px;
  border-radius: 16px;
  background: var(--header-icon-bg);
}

.restock-preview-head {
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
    font-variant-numeric: tabular-nums;
  }

  .restock-delta {
    padding: 1px 7px;
    border-radius: 999px;
    background: rgba(31, 127, 84, 0.12);
    color: #1f7f54;
    font-weight: 700;
    line-height: 16px;
  }
}

.restock-preview-cols {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 10px;
}

.restock-metric {
  text-align: center;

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
    font-size: 26px;
    font-weight: 700;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }

  &.ready strong {
    color: #1f7f54;
  }
}

.restock-arrow {
  color: var(--text-subtle);
  font-size: 18px;
  transition: color 0.15s ease, transform 0.15s ease;

  &.ready {
    color: #1f7f54;
    transform: translateX(2px);
  }
}

.restock-card {
  margin-top: 12px;
  padding: 14px;
  border-radius: 18px;
  background: var(--surface-soft);

  :deep(.el-input__wrapper) {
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

.restock-steps {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.restock-steps button {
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

  &:active {
    transform: scale(0.96);
    filter: brightness(0.95);
  }
}

.home-page :deep(.van-popup) {
  background: var(--surface);
  color: var(--text-main);
}

@media (max-width: 360px) {
  .page-header,
  .header-actions {
    gap: 6px;
  }
}
</style>
