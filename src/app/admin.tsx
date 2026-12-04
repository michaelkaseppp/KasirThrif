import AsyncStorage from "@react-native-async-storage/async-storage";
import { CameraType, CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";

const PHOTO_STORAGE_KEY = "@thriftkasir_item_photos";

export interface ThriftItem {
  id: string;
  title: string;
  category: string;
  price: number;
  size: string;
  material: string;
  condition: string;
}

export default function AdminScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [products, setProducts] = useState<ThriftItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingSupplier, setLoadingSupplier] = useState(false);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState("");
  const [size, setSize] = useState("");

  // STATE & REF UNTUK EXPO-CAMERA (MODUL 5)
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>("back");
  const [cameraVisible, setCameraVisible] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [itemPhotos, setItemPhotos] = useState<Record<string, string>>({});
  const cameraRef = useRef<CameraView | null>(null);

  // MUAT DAFTAR FOTO PRODUK YANG TERSIMPAN DI PERANGKAT
  useEffect(() => {
    AsyncStorage.getItem(PHOTO_STORAGE_KEY)
      .then((raw) => {
        if (raw) setItemPhotos(JSON.parse(raw));
      })
      .catch(() => {});
  }, []);

  // BUKA MODAL KAMERA DENGAN PENGECEKAN PERMISSION
  const handleOpenCamera = async () => {
    if (!permission) return;

    if (!permission.granted) {
      const response = await requestPermission();
      if (!response.granted) {
        Alert.alert(
          "Izin Kamera Ditolak",
          "Aktifkan izin kamera pada pengaturan perangkat untuk memotret produk thrift.",
        );
        return;
      }
    }

    setCameraVisible(true);
  };

  // GANTI KAMERA DEPAN / BELAKANG
  const toggleCameraFacing = () => {
    setFacing((current) => (current === "back" ? "front" : "back"));
  };

  // AMBIL FOTO PRODUK DARI CAMERAVIEW
  const handleTakePhoto = async () => {
    if (!cameraRef.current || capturing) return;

    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.7,
      });

      if (photo?.uri) {
        setPhotoUri(photo.uri);
        setCameraVisible(false);
      }
    } catch (err: any) {
      Alert.alert(
        "Gagal Mengambil Foto",
        err?.message || "Terjadi kesalahan kamera.",
      );
    } finally {
      setCapturing(false);
    }
  };

  // 1. READ (SELECT) DARI SUPABASE DENGAN PROTEKSI RLS
  const fetchCloudCatalog = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("thrift_items")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setProducts(data || []);
    } catch (err: any) {
      Alert.alert("Gagal Memuat Katalog", err.message);
    } finally {
      setLoadingList(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchCloudCatalog();
  }, [fetchCloudCatalog]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchCloudCatalog();
  };

  // 2. CREATE (INSERT) BARANG THRIFT KE SUPABASE + SIMPAN URI FOTO
  const handleAddProduct = async () => {
    if (!title.trim() || !category.trim() || !price.trim() || !size.trim()) {
      Alert.alert(
        "Input Tidak Lengkap",
        "Isi nama barang, kategori, harga, dan ukuran.",
      );
      return;
    }

    const numericPrice = parseInt(price.replace(/[^0-9]/g, ""), 10) || 0;
    if (numericPrice <= 0) {
      Alert.alert("Harga Tidak Valid", "Masukkan nominal harga dalam Rupiah.");
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from("thrift_items")
        .insert([
          {
            user_id: user?.id,
            title: title.trim(),
            category: category.trim(),
            price: numericPrice,
            size: size.trim().toUpperCase(),
            material: "Cotton Premium",
            condition: "Grade A",
          },
        ])
        .select();

      if (error) throw error;

      const newItemId = data?.[0]?.id;
      if (newItemId && photoUri) {
        const updatedPhotos = { ...itemPhotos, [String(newItemId)]: photoUri };
        setItemPhotos(updatedPhotos);
        await AsyncStorage.setItem(
          PHOTO_STORAGE_KEY,
          JSON.stringify(updatedPhotos),
        );
      }

      setTitle("");
      setCategory("");
      setPrice("");
      setSize("");
      setPhotoUri(null);
      fetchCloudCatalog();
      Alert.alert("Berhasil", "Barang thrift & foto tersimpan ke katalog!");
    } catch (err: any) {
      Alert.alert("Gagal Menyimpan", err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // IMPORT SUPPLIER API (MODUL 3) -> LANGSUNG SIMPAN KE CLOUD SUPABASE
  const handleImportSupplier = async () => {
    setLoadingSupplier(true);
    try {
      const response = await fetch(
        "https://dummyjson.com/products/category/mens-shirts?limit=3",
      );
      const json = await response.json();

      const mappedItems = (json.products || []).map((item: any) => ({
        user_id: user?.id,
        title: item.title,
        category: "Import Thrift",
        price: Math.round((item.price || 20) * 15000),
        size: "L",
        material: "Cotton Import",
        condition: "Grade A",
      }));

      const { error } = await supabase.from("thrift_items").insert(mappedItems);
      if (error) throw error;

      fetchCloudCatalog();
      Alert.alert(
        "Import Berhasil",
        `${mappedItems.length} stok supplier masuk ke database cloud!`,
      );
    } catch (err: any) {
      Alert.alert(
        "Error Supplier API",
        err.message || "Gagal mengambil data supplier.",
      );
    } finally {
      setLoadingSupplier(false);
    }
  };

  // 3. UPDATE KONDISI GRADE BARANG (OPTIMISTIC UI + RLS)
  const handleToggleCondition = async (item: ThriftItem) => {
    const nextCondition =
      item.condition === "Grade A" ? "Grade B (Promo)" : "Grade A";

    setProducts((prev) =>
      prev.map((p) =>
        p.id === item.id ? { ...p, condition: nextCondition } : p,
      ),
    );

    try {
      const { error } = await supabase
        .from("thrift_items")
        .update({ condition: nextCondition })
        .eq("id", item.id);

      if (error) throw error;
    } catch (err: any) {
      Alert.alert("Gagal Update Grade", err.message);
      fetchCloudCatalog();
    }
  };

  // 4. DELETE BARANG DARI CLOUD SUPABASE + BERSIHKAN FOTO LOKAL
  const handleDeleteProduct = async (id: string) => {
    setProducts((prev) => prev.filter((item) => item.id !== id));

    if (itemPhotos[String(id)]) {
      const updatedPhotos = { ...itemPhotos };
      delete updatedPhotos[String(id)];
      setItemPhotos(updatedPhotos);
      AsyncStorage.setItem(
        PHOTO_STORAGE_KEY,
        JSON.stringify(updatedPhotos),
      ).catch(() => {});
    }

    try {
      const { error } = await supabase
        .from("thrift_items")
        .delete()
        .eq("id", id);
      if (error) throw error;
    } catch (err: any) {
      Alert.alert("Gagal Menghapus", err.message);
      fetchCloudCatalog();
    }
  };

  return (
    <View style={styles.screen}>
      {/* HEADER CRIMSON */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          ⚙️ Dashboard Admin (Cloud RLS & Camera)
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* TOMBOL IMPORT SUPPLIER API */}
        <TouchableOpacity
          style={styles.supplierBtn}
          onPress={handleImportSupplier}
          disabled={loadingSupplier}
          activeOpacity={0.85}
        >
          {loadingSupplier ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <Text style={styles.supplierBtnText}>
              🌐 Import Stok dari Supplier API (Async/Await)
            </Text>
          )}
        </TouchableOpacity>

        {/* FORM TAMBAH BARANG */}
        <View style={styles.formCard}>
          <Text style={styles.cardTitle}>+ Tambah Barang Thrift Baru</Text>

          <TextInput
            style={styles.input}
            placeholder="Nama Barang (mis. Jaket Vintage 90s)"
            placeholderTextColor="#94a3b8"
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            style={styles.input}
            placeholder="Kategori (Outerwear / T-Shirt / Pants)"
            placeholderTextColor="#94a3b8"
            value={category}
            onChangeText={setCategory}
          />
          <TextInput
            style={styles.input}
            placeholder="Harga (Rp)"
            placeholderTextColor="#94a3b8"
            value={price}
            onChangeText={setPrice}
            keyboardType="numeric"
          />
          <TextInput
            style={styles.input}
            placeholder="Ukuran (S / M / L / XL)"
            placeholderTextColor="#94a3b8"
            value={size}
            onChangeText={setSize}
            autoCapitalize="characters"
          />

          {/* TOMBOL & PREVIEW FOTO PRODUK (EXPO-CAMERA) */}
          <TouchableOpacity
            style={styles.cameraBtn}
            onPress={handleOpenCamera}
            activeOpacity={0.85}
          >
            <Text style={styles.cameraBtnText}>
              {photoUri
                ? "📸 Ambil Ulang Foto Produk"
                : "📷 Ambil Foto Produk (Kamera)"}
            </Text>
          </TouchableOpacity>

          {photoUri && (
            <View style={styles.previewBox}>
              <Image source={{ uri: photoUri }} style={styles.previewImage} />
              <View style={styles.previewMeta}>
                <Text style={styles.previewTitle}>Foto Produk Siap</Text>
                <Text style={styles.previewSub} numberOfLines={1}>
                  {photoUri}
                </Text>
                <TouchableOpacity onPress={() => setPhotoUri(null)}>
                  <Text style={styles.removePhotoText}>Hapus Foto</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity
            style={[styles.addBtn, submitting && { opacity: 0.6 }]}
            onPress={handleAddProduct}
            disabled={submitting}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text style={styles.addBtnText}>+ Tambah Ke Katalog Cloud</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* DAFTAR STOK KATALOG */}
        <Text style={styles.sectionTitle}>
          Stok Katalog Cloud ({products.length} Items)
        </Text>

        {loadingList ? (
          <ActivityIndicator
            size="small"
            color="#e11d48"
            style={{ marginVertical: 20 }}
          />
        ) : products.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              Belum ada stok untuk akun kasir ini. Tambahkan barang di atas atau
              import dari Supplier API.
            </Text>
          </View>
        ) : (
          products.map((item) => (
            <View key={item.id} style={styles.itemCard}>
              {itemPhotos[String(item.id)] && (
                <Image
                  source={{ uri: itemPhotos[String(item.id)] }}
                  style={styles.itemThumb}
                />
              )}

              <View style={styles.itemInfo}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemMeta}>
                  {item.category} | Size: {item.size}
                </Text>

                <View style={styles.priceGradeRow}>
                  <Text style={styles.itemPrice}>
                    Rp {Number(item.price).toLocaleString("id-ID")}
                  </Text>
                  <TouchableOpacity
                    style={[
                      styles.gradeBadge,
                      item.condition === "Grade A"
                        ? styles.gradeA
                        : styles.gradeB,
                    ]}
                    onPress={() => handleToggleCondition(item)}
                  >
                    <Text style={styles.gradeText}>{item.condition} ↻</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => handleDeleteProduct(item.id)}
              >
                <Text style={styles.deleteBtnText}>Hapus</Text>
              </TouchableOpacity>
            </View>
          ))
        )}

        {/* KEMBALI KE MENU UTAMA */}
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.replace("/" as any)}
        >
          <Text style={styles.backBtnText}>← Kembali Ke Menu Utama</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* MODAL FULLSCREEN CAMERAVIEW */}
      <Modal
        visible={cameraVisible}
        animationType="slide"
        onRequestClose={() => setCameraVisible(false)}
      >
        <View style={styles.cameraContainer}>
          <CameraView ref={cameraRef} style={{ flex: 1 }} facing={facing} />

          <View style={styles.cameraTopBar}>
            <Text style={styles.cameraHint}>
              Mode Kamera: {facing === "back" ? "Belakang" : "Depan"}
            </Text>
            <TouchableOpacity
              style={styles.closeCameraBtn}
              onPress={() => setCameraVisible(false)}
            >
              <Text style={styles.closeCameraText}>✕ Tutup</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.cameraControls}>
            <TouchableOpacity
              style={styles.flipBtn}
              onPress={toggleCameraFacing}
            >
              <Text style={styles.controlText}>🔄 Flip Kamera</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.shutterBtn}
              onPress={handleTakePhoto}
              disabled={capturing}
            >
              <Text style={styles.shutterText}>
                {capturing ? "Menyimpan..." : "📸 Jepret Foto"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#f1f5f9",
  },
  header: {
    backgroundColor: "#9f1239",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "800",
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  supplierBtn: {
    backgroundColor: "#0284c7",
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 14,
  },
  supplierBtnText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 13,
  },
  formCard: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  cardTitle: {
    color: "#0f172a",
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 12,
  },
  input: {
    backgroundColor: "#f8fafc",
    color: "#0f172a",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    marginBottom: 10,
  },
  cameraBtn: {
    backgroundColor: "#0f172a",
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: "center",
    marginBottom: 10,
  },
  cameraBtnText: {
    color: "#f8fafc",
    fontWeight: "700",
    fontSize: 13,
  },
  previewBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    padding: 8,
    marginBottom: 10,
    gap: 10,
  },
  previewImage: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: "#e2e8f0",
  },
  previewMeta: {
    flex: 1,
  },
  previewTitle: {
    color: "#0f172a",
    fontSize: 13,
    fontWeight: "700",
  },
  previewSub: {
    color: "#64748b",
    fontSize: 11,
    marginVertical: 2,
  },
  removePhotoText: {
    color: "#dc2626",
    fontSize: 12,
    fontWeight: "700",
  },
  addBtn: {
    backgroundColor: "#e11d48",
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 4,
  },
  addBtnText: {
    color: "#ffffff",
    fontWeight: "800",
    fontSize: 14,
  },
  sectionTitle: {
    color: "#0f172a",
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 10,
  },
  emptyCard: {
    backgroundColor: "#ffffff",
    padding: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 14,
  },
  emptyText: {
    color: "#64748b",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
  },
  itemCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  itemThumb: {
    width: 52,
    height: 52,
    borderRadius: 8,
    marginRight: 10,
    backgroundColor: "#e2e8f0",
  },
  itemInfo: {
    flex: 1,
    marginRight: 10,
  },
  itemTitle: {
    color: "#0f172a",
    fontSize: 14,
    fontWeight: "800",
  },
  itemMeta: {
    color: "#64748b",
    fontSize: 12,
    marginTop: 2,
  },
  priceGradeRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
    gap: 8,
  },
  itemPrice: {
    color: "#16a34a",
    fontSize: 14,
    fontWeight: "800",
  },
  gradeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  gradeA: {
    backgroundColor: "#dbeafe",
  },
  gradeB: {
    backgroundColor: "#fef3c7",
  },
  gradeText: {
    color: "#1e293b",
    fontSize: 11,
    fontWeight: "700",
  },
  deleteBtn: {
    backgroundColor: "#dc2626",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  deleteBtnText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 12,
  },
  backBtn: {
    backgroundColor: "#334155",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 10,
  },
  backBtnText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 14,
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: "#000000",
  },
  cameraTopBar: {
    position: "absolute",
    top: 48,
    left: 16,
    right: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cameraHint: {
    color: "#ffffff",
    backgroundColor: "rgba(15, 23, 42, 0.75)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: "700",
  },
  closeCameraBtn: {
    backgroundColor: "#dc2626",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  closeCameraText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  cameraControls: {
    position: "absolute",
    bottom: 36,
    left: 20,
    right: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  flipBtn: {
    flex: 1,
    backgroundColor: "#334155",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  shutterBtn: {
    flex: 1.4,
    backgroundColor: "#e11d48",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  controlText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 14,
  },
  shutterText: {
    color: "#ffffff",
    fontWeight: "800",
    fontSize: 14,
  },
});
