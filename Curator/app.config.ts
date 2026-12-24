import { config as loadEnv } from "dotenv";
import { resolve } from "path";
import type { ExpoConfig, ConfigContext } from "expo/config";

loadEnv({ path: resolve(process.cwd(), ".env"), override: true });

// LOCAL_* are set only by `npm run dev:local` (scripts/local-db.mjs): local Supabase instead of live.
const supabaseUrl =
  process.env.LOCAL_SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "";
const supabaseAnonKey =
  process.env.LOCAL_SUPABASE_ANON_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY ?? "";
const tmdbApiKey = process.env.EXPO_PUBLIC_TMDB_API_KEY ?? process.env.TMDB_API_KEY ?? "";

/** EAS cloud builds set this; local `expo start` does not. */
const isEasBuild = process.env.EAS_BUILD === "true";

if (isEasBuild && (!supabaseUrl || !supabaseAnonKey || !tmdbApiKey)) {
  throw new Error(
    [
      "Missing EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, or EXPO_PUBLIC_TMDB_API_KEY.",
      "Set them as EAS project environment variables before building:",
      "  npx eas-cli env:create --name EXPO_PUBLIC_SUPABASE_URL --environment production",
      "  npx eas-cli env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --environment production",
      "  npx eas-cli env:create --name EXPO_PUBLIC_TMDB_API_KEY --environment production"
    ].join("\n")
  );
}

const appConfig: ExpoConfig = {
  name: "Curator",
  slug: "curator",
  version: "1.1.2",
  orientation: "portrait",
  scheme: "curator",
  userInterfaceStyle: "dark",
  icon: "./assets/images/icon.png",
  platforms: ["ios", "web"],
  ios: {
    supportsTablet: false,
    bundleIdentifier: "com.curator.mvp",
    infoPlist: {
      NSPhotoLibraryUsageDescription:
        "Curator uses your photo library so you can set a profile picture.",
      ITSAppUsesNonExemptEncryption: false
    },
    // Copied from the installed packages: Apple doesn't always read theirs.
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryFileTimestamp",
          NSPrivacyAccessedAPITypeReasons: ["0A2A.1", "3B52.1", "C617.1"]
        },
        {
          NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults",
          NSPrivacyAccessedAPITypeReasons: ["CA92.1"]
        },
        {
          NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategorySystemBootTime",
          NSPrivacyAccessedAPITypeReasons: ["35F9.1"]
        },
        {
          NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryDiskSpace",
          NSPrivacyAccessedAPITypeReasons: ["85F4.1", "E174.1"]
        }
      ]
    }
  },
  plugins: [
    "expo-router",
    "expo-status-bar",
    [
      "expo-font",
      {
        fonts: [
          "./node_modules/@expo-google-fonts/archivo/900Black/Archivo_900Black.ttf",
          "./node_modules/@expo-google-fonts/lora/400Regular_Italic/Lora_400Regular_Italic.ttf",
          "./node_modules/@expo-google-fonts/space-grotesk/400Regular/SpaceGrotesk_400Regular.ttf",
          "./node_modules/@expo-google-fonts/space-grotesk/500Medium/SpaceGrotesk_500Medium.ttf"
        ]
      }
    ],
    [
      "expo-splash-screen",
      {
        backgroundColor: "#0A0A0A",
        image: "./assets/images/splash-icon.png",
        imageWidth: 220
      }
    ],
    [
      "expo-image-picker",
      {
        photosPermission: "Allow Curator to access your photos to set a profile picture.",
        cameraPermission: false,
        microphonePermission: false
      }
    ],
    [
      "expo-notifications",
      {
        color: "#E50914"
      }
    ]
  ],
  experiments: {
    typedRoutes: true
  },
  extra: {
    supabaseUrl,
    supabaseAnonKey,
    tmdbApiKey,
    eas: {
      projectId: "aabcd54b-8d46-44a1-95ed-9cc82f7ae685"
    }
  },
  owner: "keneann1"
};

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  ...appConfig
});
