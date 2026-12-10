import { computed, ref, type Ref } from "vue";
import { showConfirmDialog } from "vant";
import { toastSuccess, toastError } from "@/utils/toast";
import type { useStockRecords } from "./useStockRecords";
import { createEmptyMaterialForm, createId, isValidAmount, printMaterialAmounts } from "@/utils/stockData.ts";
import type { EditorType, Material, MaterialProductLink, PrintFilament, Product } from "@/types/stock";

export function useMaterialEditor(
  materials: Ref<Material[]>,
  products: Ref<Product[]>,
  printFilaments: Ref<PrintFilament[]>,
  printPriceMultiplier: Ref<number>,
  commit: ReturnType<typeof useStockRecords>["commit"],
) {
  const materialEditor = ref({
    show: false,
    type: "add" as EditorType,
    form: createEmptyMaterialForm(),
    productLinks: [] as MaterialProductLink[],
  });
  const restock = ref({ show: false, materialId: "", quantity: 0 });
  const restockMaterial = computed(() => materials.value.find((item) => item.id === restock.value.materialId));
  const restockTotal = computed(() => {
    const material = restockMaterial.value;
    const quantity = restock.value.quantity;
    if (!material || material.untracked || !Number.isFinite(quantity) || quantity <= 0) return null;
    const total = Number((material.num + quantity).toPrecision(15));
    return Number.isFinite(total) && total > material.num ? total : null;
  });

  function openRestock(item: Material) {
    if (item.untracked) return;
    restock.value = { show: true, materialId: item.id, quantity: 0 };
  }

  async function submitRestock() {
    const material = restockMaterial.value;
    const total = restockTotal.value;
    if (!restock.value.show || !material || total === null) return;

    const nextMaterials = materials.value.map((item) =>
      item.id === material.id ? { ...item, num: total } : item,
    );
    if (!await commit({ materials: nextMaterials }, { reason: "restock" })) return;
    restock.value.show = false;
    toastSuccess(`已补库存，${material.name}当前库存 ${total}`);
  }

  function openMaterialEditor(item?: Material) {
    materialEditor.value.type = item ? "edit" : "add";
    materialEditor.value.form = item
      ? { ...item, unitCost: item.unitCost ?? 0, printing: item.printing && { ...item.printing } }
      : createEmptyMaterialForm();
    materialEditor.value.productLinks = [];
    materialEditor.value.show = true;
  }

  function setMaterialLinkedProducts(productIds: string[]) {
    const previousLinks = new Map(materialEditor.value.productLinks.map((link) => [link.productId, link]));
    materialEditor.value.productLinks = [...new Set(productIds)].map((productId) =>
      previousLinks.get(productId) ?? { productId, quantity: 1 },
    );
  }

  async function submitMaterialEditor() {
    if (!materialEditor.value.show) return;
    const name = materialEditor.value.form.name.trim();
    if (!name) {
      toastError("请输入备料名称");
      return;
    }

    const duplicated = materials.value.some((item) => item.name === name && item.id !== materialEditor.value.form.id);
    if (duplicated) {
      toastError("备料名称已存在");
      return;
    }

    const form = materialEditor.value.form;
    const { printing } = form;
    const amounts = printMaterialAmounts(printing, printFilaments.value, printPriceMultiplier.value);
    if (printing && !amounts) {
      toastError("请选择打印耗材并填写有效用料");
      return;
    }
    const untracked = Boolean(printing) || form.untracked === true;
    const num = untracked
      ? materials.value.find((item) => item.id === form.id)?.num ?? 0
      : Number(form.num ?? 0);
    if (!Number.isFinite(num) || num < 0) {
      toastError("请输入有效库存");
      return;
    }
    const unitCost = amounts?.price ?? form.unitCost;
    if (!isValidAmount(unitCost)) {
      toastError("请输入有效的单件成本");
      return;
    }
    const isNew = materialEditor.value.type === "add";
    if (!isNew && !materials.value.some((item) => item.id === form.id)) return;
    const materialId = isNew ? createId("material") : form.id;
    const material = { id: materialId, name, num, unitCost, untracked, printing };
    const nextMaterials = isNew
      ? [...materials.value, material]
      : materials.value.map((item) => item.id === form.id ? { ...item, ...material } : item);

    const quantities = new Map<string, number>();
    for (const { productId, quantity } of isNew ? materialEditor.value.productLinks : []) {
      if (!products.value.some((product) => product.id === productId && product.status === "active")) {
        toastError("所选货品已停产或删除，请重新选择");
        return;
      }
      if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity < 1 || quantity > 1000) {
        toastError("请输入 1 到 1000 之间的每件用量");
        return;
      }
      quantities.set(productId, quantity);
    }

    const nextProducts = quantities.size ? products.value.map((product) => {
      const quantity = quantities.get(product.id);
      if (quantity === undefined) return product;
      return { ...product, recipe: [...product.recipe, { materialId, quantity }] };
    }) : undefined;
    const changes = nextProducts ? { materials: nextMaterials, products: nextProducts } : { materials: nextMaterials };
    if (!await commit(changes, { reason: isNew ? "initial" : "adjustment" })) return;
    materialEditor.value.show = false;
    if (quantities.size) toastSuccess(`已添加备料并关联 ${quantities.size} 款货品`);
  }

  function removeMaterial(id: string) {
    showConfirmDialog({
      title: "删除备料",
      message: "删除后，相关货品配方也会移除该备料，确认继续吗？",
      confirmButtonText: "删除",
      className: "danger-dialog",
    }).then(async () => {
      const nextMaterials = materials.value.filter((item) => item.id !== id);
      const nextProducts = products.value.map((product) => ({
        ...product,
        recipe: product.recipe.filter((item) => item.materialId !== id),
      }));
      if (!await commit({ materials: nextMaterials, products: nextProducts }, { reason: "removal" })) return;
      toastSuccess("备料已删除");
    }).catch(() => {
    });
  }

  return {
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
  };
}
