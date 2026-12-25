import type { ExpoConfig } from "expo/config";

// Paket kimliği APNs konusudur: değişirse supabase/functions/mobil-bildirim APNS_PAKET de değişmeli.
const PAKET = "com.kuaforrandevun.panel";

// Geliştirme derlemesi (eas.json development) Apple'ın deneme bildirim sunucusunu kullanır.
const APNS = process.env.EAS_BUILD_PROFILE === "development" ? "development" : "production";

const config: ExpoConfig = {
  name: "Kuaför Paneli",
  slug: "kuafor-paneli",
  owner: "berkehanbtr",
  scheme: "kuaforpanel",
  version: "1.0.1",
  orientation: "default",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: PAKET,
    supportsTablet: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      CFBundleDevelopmentRegion: "tr",
      CFBundleLocalizations: ["tr"],
      NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true },
      LSApplicationQueriesSchemes: ["whatsapp", "tel", "sms"],
      NSFaceIDUsageDescription: "Uygulama kilidini Face ID ile açmak için kullanılır.",
    },
    entitlements: {
      "com.apple.developer.usernotifications.time-sensitive": true,
      // Açıkça yazılır: expo-widgets eklentisi yoksa "development" bırakıyor, mağaza sürümünde bildirim gelmez.
      "aps-environment": APNS,
    },
    // Apple gizlilik bildirimi: veri yalnız uygulamanın çalışması için, izleme yok.
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [
        "NSPrivacyCollectedDataTypeName",
        "NSPrivacyCollectedDataTypePhoneNumber",
        "NSPrivacyCollectedDataTypeEmailAddress",
        "NSPrivacyCollectedDataTypeUserID",
        "NSPrivacyCollectedDataTypeDeviceID",
        "NSPrivacyCollectedDataTypePhotosorVideos",
        "NSPrivacyCollectedDataTypePurchaseHistory",
        "NSPrivacyCollectedDataTypePhysicalAddress", // salonun adresi
        "NSPrivacyCollectedDataTypeOtherUserContent", // randevu kayıtları
      ].map((t) => ({
        NSPrivacyCollectedDataType: t,
        NSPrivacyCollectedDataTypeLinked: true,
        NSPrivacyCollectedDataTypeTracking: false,
        NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
      })),
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults", NSPrivacyAccessedAPITypeReasons: ["CA92.1", "1C8F.1"] },
      ],
    },
  },
  android: { package: PAKET },
  web: { bundler: "metro", output: "single" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-font",
    "expo-image",
    "expo-local-authentication",
    ["expo-notifications", { mode: APNS }],
    ["expo-splash-screen", { image: "./assets/splash-icon.png", imageWidth: 160, backgroundColor: "#f6f6f3", dark: { backgroundColor: "#12161b" } }],
    ["expo-image-picker", { photosPermission: "Salon ve kuaför fotoğrafı seçmek için kullanılır.", cameraPermission: false, microphonePermission: false }],
    [
      "expo-widgets",
      {
        enablePushNotifications: true,
        frequentUpdates: true,
        widgets: [
          {
            name: "SiradakiRandevu",
            displayName: "Sıradaki randevu",
            description: "Sıradaki randevuya kalan süre ve günün geri kalanı.",
            ios: {
              supportedFamilies: ["systemSmall", "systemMedium", "accessoryRectangular", "accessoryInline", "accessoryCircular"],
              initialLayout: "./src/widgets/siradaki-randevu.tsx",
            },
          },
        ],
      },
    ],
  ],
  experiments: { typedRoutes: false },
  extra: { eas: { projectId: "54ba084b-c15a-4776-990f-d9af9f42beee" } }, // expo.dev projesi; gizli değildir
};
export default config;
