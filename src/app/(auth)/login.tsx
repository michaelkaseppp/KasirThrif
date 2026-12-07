import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../lib/supabase";

export default function KasirLoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [kasirName, setKasirName] = useState("");
  const [isRegistering, setIsRegistering] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const showNotification = (
    title: string,
    message: string,
    type: "error" | "success" = "error",
  ) => {
    setFeedbackMsg({ type, text: `${title}: ${message}` });
    if (Platform.OS !== "web") {
      Alert.alert(title, message);
    }
  };

  const handleAuth = async () => {
    setFeedbackMsg(null);
    const cleanEmail = email.trim();
    const cleanPassword = password.trim();
    const cleanName = kasirName.trim();

    if (!cleanEmail || !cleanPassword) {
      showNotification(
        "Data Belum Lengkap",
        "Masukkan email dan password akun kasir.",
      );
      return;
    }

    if (cleanPassword.length < 6) {
      showNotification(
        "Password Terlalu Pendek",
        "Password minimal terdiri dari 6 karakter.",
      );
      return;
    }

    if (isRegistering && !cleanName) {
      showNotification(
        "Nama Kasir Kosong",
        "Masukkan nama kasir atau nama cabang toko thrift.",
      );
      return;
    }

    setLoading(true);
    try {
      if (isRegistering) {
        const { error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: cleanPassword,
          options: {
            data: {
              callsign: cleanName,
              role: "kasir_admin",
            },
          },
        });

        if (error) {
          showNotification("Registrasi Gagal", error.message, "error");
        } else {
          showNotification(
            "Akun Kasir Terdaftar",
            "Silakan masuk menggunakan email dan password yang baru didaftarkan.",
            "success",
          );
          setIsRegistering(false);
          setPassword("");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: cleanPassword,
        });

        if (error) {
          showNotification("Akses Ditolak", error.message, "error");
        } else {
          router.replace("/" as any);
        }
      }
    } catch {
      showNotification(
        "Gangguan Koneksi",
        "Gagal terhubung ke server autentikasi Supabase.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <View style={styles.brandHeader}>
            <Text style={styles.brandTitle}>🛍️ THRIFTKASIR</Text>
            <Text style={styles.brandBadge}>SECURE POS AUTHENTICATION</Text>
            <Text style={styles.brandSubtitle}>
              {isRegistering
                ? "Daftarkan akun kasir/admin baru untuk mengelola katalog cloud"
                : "Masuk untuk mengakses sistem kasir & katalog toko thrift"}
            </Text>
          </View>

          {isRegistering && (
            <View style={styles.inputGroup}>
              <Text style={styles.label}>NAMA KASIR / CABANG</Text>
              <TextInput
                style={styles.input}
                placeholder="Contoh: Mekell - Malang HQ"
                placeholderTextColor="#64748b"
                value={kasirName}
                onChangeText={setKasirName}
                editable={!loading}
              />
            </View>
          )}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>EMAIL KASIR</Text>
            <TextInput
              style={styles.input}
              placeholder="kasir@thriftstore.id"
              placeholderTextColor="#64748b"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>PASSWORD AKSES</Text>
            <TextInput
              style={styles.input}
              placeholder="Minimal 6 karakter..."
              placeholderTextColor="#64748b"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              editable={!loading}
            />
          </View>

          {feedbackMsg && (
            <View
              style={[
                styles.feedbackBox,
                feedbackMsg.type === "success"
                  ? styles.feedbackSuccess
                  : styles.feedbackError,
              ]}
            >
              <Text
                style={[
                  styles.feedbackText,
                  feedbackMsg.type === "success"
                    ? styles.feedbackTextSuccess
                    : styles.feedbackTextError,
                ]}
              >
                {feedbackMsg.text}
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
            onPress={handleAuth}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color="#ffffff" size="small" />
                <Text style={styles.primaryBtnText}>Memproses...</Text>
              </View>
            ) : (
              <Text style={styles.primaryBtnText}>
                {isRegistering
                  ? "Daftarkan Akun Kasir"
                  : "Masuk ke Sistem Kasir →"}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.switchBtn}
            onPress={() => {
              setIsRegistering(!isRegistering);
              setFeedbackMsg(null);
            }}
            disabled={loading}
          >
            <Text style={styles.switchText}>
              {isRegistering
                ? "Sudah punya akun kasir? Masuk di sini"
                : "Belum punya akun kasir? Daftar baru di sini"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#0f172a",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
  },
  card: {
    backgroundColor: "#1e293b",
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: "#334155",
    maxWidth: 440,
    width: "100%",
    alignSelf: "center",
  },
  brandHeader: {
    alignItems: "center",
    marginBottom: 22,
  },
  brandTitle: {
    color: "#ffffff",
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  brandBadge: {
    color: "#38bdf8",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginTop: 4,
    marginBottom: 8,
  },
  brandSubtitle: {
    color: "#94a3b8",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
  },
  inputGroup: {
    marginBottom: 14,
  },
  label: {
    color: "#94a3b8",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#0f172a",
    color: "#ffffff",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "#334155",
    fontSize: 14,
  },
  feedbackBox: {
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
    borderWidth: 1,
  },
  feedbackError: {
    backgroundColor: "#450a0a",
    borderColor: "#dc2626",
  },
  feedbackSuccess: {
    backgroundColor: "#052e16",
    borderColor: "#16a34a",
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  feedbackTextError: {
    color: "#fca5a5",
  },
  feedbackTextSuccess: {
    color: "#86efac",
  },
  primaryBtn: {
    backgroundColor: "#2563eb",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 6,
  },
  primaryBtnDisabled: {
    backgroundColor: "#1d4ed8",
    opacity: 0.65,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  primaryBtnText: {
    color: "#ffffff",
    fontWeight: "800",
    fontSize: 15,
  },
  switchBtn: {
    marginTop: 14,
    paddingVertical: 8,
    alignItems: "center",
  },
  switchText: {
    color: "#94a3b8",
    fontSize: 13,
    fontWeight: "600",
  },
});
