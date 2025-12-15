import React, {
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
} from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  Image,
  Alert,
  PermissionsAndroid,
  Platform,
  TouchableOpacity,
  KeyboardAvoidingView,
  StatusBar,
  ActivityIndicator,
} from "react-native";
import {
  auth,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot,
  signOut,
} from "../firebase";
import { messagesCollection } from "../firebase";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../App";
import { AuthContext } from "../App";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { launchImageLibrary, Asset } from "react-native-image-picker";

type MessageType = {
  id: string;
  text: string;
  user: string;
  createdAt: { seconds: number; nanoseconds: number } | null;
  imageUrl?: string | null;
  userId?: string;
};

type Props = NativeStackScreenProps<RootStackParamList, "Chat">;

const LOCAL_MESSAGES_KEY = "chatapp_local_messages";

const formatTime = (timestamp: { seconds: number } | null) => {
  if (!timestamp) return "";
  const date = new Date(timestamp.seconds * 1000);
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function ChatScreen({ navigation }: Props) {
  const { user } = useContext(AuthContext);
  const [message, setMessage] = useState<string>("");
  const [messages, setMessages] = useState<MessageType[]>([]);
  const [uploading, setUploading] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  const displayName =
    user?.displayName || user?.email?.split("@")[0] || "Pengguna";

  useLayoutEffect(() => {
    navigation.setOptions({
      headerStyle: {
        backgroundColor: "#4A90D9",
      },
      headerTintColor: "#fff",
      headerTitleStyle: {
        fontWeight: "bold",
      },
      title: "Chat Room",
      headerRight: () => (
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
          <Text style={styles.logoutText}>Keluar</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, displayName]);

  useEffect(() => {
    const loadOfflineMessages = async () => {
      try {
        const raw = await AsyncStorage.getItem(LOCAL_MESSAGES_KEY);
        if (raw) {
          setMessages(JSON.parse(raw));
        }
      } catch (err) {
        console.warn("Gagal membaca pesan lokal", err);
      }
    };
    loadOfflineMessages();
  }, []);

  useEffect(() => {
    const q = query(messagesCollection, orderBy("createdAt", "asc"));
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        const list: MessageType[] = [];
        snapshot.forEach((doc) => {
          list.push({
            id: doc.id,
            ...(doc.data() as Omit<MessageType, "id">),
          });
        });
        if (snapshot.metadata.fromCache && list.length === 0) {
          return;
        }
        setMessages(list);
        AsyncStorage.setItem(LOCAL_MESSAGES_KEY, JSON.stringify(list)).catch(
          (err) => console.warn("Gagal menyimpan pesan lokal", err)
        );
      },
      (error) => {
        console.warn("Realtime listener error", error);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages]);

  const sendMessage = async () => {
    if (!message.trim() || !user) return;
    await addDoc(messagesCollection, {
      text: message,
      user: displayName,
      userId: user.uid,
      imageUrl: null,
      createdAt: serverTimestamp(),
    });
    setMessage("");
  };

  const handleLogout = async () => {
    Alert.alert("Konfirmasi", "Yakin ingin keluar?", [
      { text: "Batal", style: "cancel" },
      {
        text: "Keluar",
        style: "destructive",
        onPress: async () => {
          try {
            await signOut(auth);
          } catch (err) {
            Alert.alert("Gagal keluar", err instanceof Error ? err.message : "");
          }
        },
      },
    ]);
  };

  const requestGalleryPermission = async () => {
    if (Platform.OS !== "android") return true;
    const permission =
      Platform.Version >= 33
        ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES
        : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE;
    const granted = await PermissionsAndroid.request(permission, {
      title: "Izin akses foto",
      message: "Aplikasi perlu akses galeri untuk mengunggah gambar",
      buttonPositive: "Izinkan",
    });
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  };

  const sendImageMessage = async () => {
    if (!user) return;
    const allowed = await requestGalleryPermission();
    if (!allowed) {
      Alert.alert(
        "Izin dibutuhkan",
        "Mohon izinkan akses foto untuk mengunggah gambar"
      );
      return;
    }
    const result = await launchImageLibrary({
      mediaType: "photo",
      quality: 0.7,
      selectionLimit: 1,
      includeBase64: true,
    });
    if (result.didCancel || !result.assets || result.assets.length === 0) {
      return;
    }
    const asset = result.assets[0];
    await uploadAsset(asset);
  };

  const uploadAsset = async (asset: Asset) => {
    if (!user) return;
    if (!asset.base64) {
      Alert.alert("Upload gagal", "Gagal membaca data gambar");
      return;
    }
    setUploading(true);
    try {
      const base64Image = `data:${asset.type || "image/jpeg"};base64,${asset.base64}`;

      await addDoc(messagesCollection, {
        text: message.trim(),
        user: displayName,
        userId: user.uid,
        imageUrl: base64Image,
        createdAt: serverTimestamp(),
      });
      setMessage("");
    } catch (err) {
      console.error("Upload error:", err);
      Alert.alert(
        "Upload gagal",
        err instanceof Error ? err.message : "Terjadi kesalahan"
      );
    } finally {
      setUploading(false);
    }
  };

  const renderItem = ({ item }: { item: MessageType }) => {
    const isMyMessage = item.userId === user?.uid;
    return (
      <View
        style={[
          styles.messageWrapper,
          isMyMessage ? styles.myMessageWrapper : styles.otherMessageWrapper,
        ]}
      >
        <View
          style={[
            styles.messageBubble,
            isMyMessage ? styles.myMessage : styles.otherMessage,
          ]}
        >
          {!isMyMessage && <Text style={styles.senderName}>{item.user}</Text>}
          {item.imageUrl ? (
            <Image
              source={{ uri: item.imageUrl }}
              style={styles.messageImage}
              resizeMode="cover"
            />
          ) : null}
          {item.text ? (
            <Text style={[styles.messageText, isMyMessage && styles.myMessageText]}>
              {item.text}
            </Text>
          ) : null}
          <Text style={[styles.timestamp, isMyMessage && styles.myTimestamp]}>
            {formatTime(item.createdAt)}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={90}
    >
      <StatusBar barStyle="light-content" backgroundColor="#4A90D9" />

      {/* Welcome Banner */}
      <View style={styles.welcomeBanner}>
        <Text style={styles.welcomeText}>Hai, {displayName}! 👋</Text>
      </View>

      {/* Messages List */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.messagesList}
        showsVerticalScrollIndicator={false}
      />

      {/* Input Area */}
      <View style={styles.inputContainer}>
        <TouchableOpacity
          style={styles.attachButton}
          onPress={sendImageMessage}
          disabled={uploading}
        >
          {uploading ? (
            <ActivityIndicator size="small" color="#4A90D9" />
          ) : (
            <Text style={styles.attachIcon}>📷</Text>
          )}
        </TouchableOpacity>

        <View style={styles.inputWrapper}>
          <TextInput
            style={styles.textInput}
            placeholder="Ketik pesan..."
            placeholderTextColor="#999"
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={1000}
          />
        </View>

        <TouchableOpacity
          style={[
            styles.sendButton,
            !message.trim() && styles.sendButtonDisabled,
          ]}
          onPress={sendMessage}
          disabled={!message.trim()}
        >
          <Text style={styles.sendIcon}>➤</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#E8F0F7",
  },
  welcomeBanner: {
    backgroundColor: "#4A90D9",
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  welcomeText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  messagesList: {
    paddingHorizontal: 12,
    paddingVertical: 16,
  },
  messageWrapper: {
    marginVertical: 4,
  },
  myMessageWrapper: {
    alignItems: "flex-end",
  },
  otherMessageWrapper: {
    alignItems: "flex-start",
  },
  messageBubble: {
    maxWidth: "80%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  myMessage: {
    backgroundColor: "#4A90D9",
    borderBottomRightRadius: 4,
  },
  otherMessage: {
    backgroundColor: "#fff",
    borderBottomLeftRadius: 4,
  },
  senderName: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#4A90D9",
    marginBottom: 4,
  },
  messageText: {
    fontSize: 15,
    color: "#333",
    lineHeight: 20,
  },
  myMessageText: {
    color: "#fff",
  },
  messageImage: {
    width: 200,
    height: 200,
    borderRadius: 12,
    marginBottom: 6,
  },
  timestamp: {
    fontSize: 11,
    color: "#999",
    marginTop: 4,
    alignSelf: "flex-end",
  },
  myTimestamp: {
    color: "rgba(255,255,255,0.7)",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#E8ECF0",
  },
  attachButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#F0F4F8",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  attachIcon: {
    fontSize: 22,
  },
  inputWrapper: {
    flex: 1,
    backgroundColor: "#F5F7FA",
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 4,
    maxHeight: 120,
  },
  textInput: {
    fontSize: 16,
    color: "#333",
    paddingVertical: 10,
    maxHeight: 100,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#4A90D9",
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 8,
    shadowColor: "#4A90D9",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  sendButtonDisabled: {
    backgroundColor: "#B0C4DE",
  },
  sendIcon: {
    fontSize: 20,
    color: "#fff",
  },
  logoutButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 16,
  },
  logoutText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
});
