import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { router, type Href } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { ActivityIndicator, Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from "react-native";
import { Text } from "./AppText";
import { updateUserProfile, uploadProfileAvatar } from "../lib/profile";
import { importLetterboxdRatings, type LetterboxdImportSummary } from "../lib/letterboxdImport";
import {
  getPutMeOnRequestNotificationsEnabled,
  setPutMeOnRequestNotificationsEnabled
} from "../lib/putMeOnNotifications";
import {
  COLOR_ROLE_LABELS,
  createPosterThemeFromTitle,
  DEFAULT_ROLE_COLORS,
  posterUri
} from "../lib/posterPalette";
import { DEFAULT_APP_THEME_ID, getFeaturedAppThemes, getPremadeAppTheme, swatchesForAppTheme } from "../lib/premadeAppThemes";
import { getFeaturedPremadeThemes, premadeAsSearchResult } from "../lib/premadePosterThemes";
import { PRIVACY_URL, WHO_CAN_SEE_YOU } from "../lib/social";
import { requestSplashReplay } from "../lib/splashReplay";
import { useAuth } from "../providers/AuthProvider";
import { useTheme } from "../providers/ThemeProvider";
import type { ColorScheme } from "../theme/colorSchemes";
import { POSTER_RADIUS, spacing, type } from "../theme";
import type { TmdbSearchResult } from "../types";
import { MovieSearchPanel } from "./MovieSearchModal";
import { RequestLineSheet } from "./RequestLineSheet";
import { SplashCustomizeSettings } from "./SplashCustomizeSettings";
import { ContentSubTabs } from "./ContentSubTabs";
import { showError, showToast } from "./Toast";

/** Public. Also in docs/privacy.html and on the App Store support page. */
const SUPPORT_EMAIL = "curatorapp.support@gmail.com";

type SettingsModalProps = {
  visible: boolean;
  onClose: () => void;
  onSignOut: () => void;
};

const SETTINGS_TABS = ["Account", "Theme", "Splash", "Data"] as const;
type SettingsTab = (typeof SETTINGS_TABS)[number];

const ROLE_KEYS = Object.keys(COLOR_ROLE_LABELS) as (keyof ColorScheme)[];

type ProfileDraft = {
  username: string;
  bio: string;
  avatarUrl: string;
  favoriteFilm: TmdbSearchResult | null;
};

function favoriteFilmFromProfile(profile: ReturnType<typeof useAuth>["profile"]): TmdbSearchResult | null {
  if (!profile?.favorite_film_tmdb_id || !profile.favorite_film_media_type || !profile.favorite_film_title) {
    return null;
  }

  return {
    id: profile.favorite_film_tmdb_id,
    media_type: profile.favorite_film_media_type,
    title: profile.favorite_film_title,
    year: profile.favorite_film_year ?? "Unknown",
    poster_path: profile.favorite_film_poster_path ?? null,
    overview: null
  };
}

export function SettingsModal({ visible, onClose, onSignOut }: SettingsModalProps) {
  const { user, profile, refreshProfile, deleteAccount } = useAuth();
  const [deletingAccount, setDeletingAccount] = useState(false);

  function confirmDeleteAccount() {
    Alert.alert(
      "Delete your account?",
      "This permanently deletes your profile, recommendations, ratings, rankings, lists, requests and friends. It can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete account",
          style: "destructive",
          onPress: () => {
            void runDeleteAccount();
          }
        }
      ]
    );
  }

  async function runDeleteAccount() {
    setDeletingAccount(true);
    try {
      await deleteAccount();
      onClose();
    } catch (error) {
      showError("Could not delete account", (error as Error).message);
    } finally {
      setDeletingAccount(false);
    }
  }
  const {
    colors,
    mode,
    appThemeId,
    isAppTheme,
    posterTheme,
    isPosterTheme,
    setMode,
    applyAppTheme,
    applyPosterTheme,
    resetToDefaultTheme
  } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [activeTab, setActiveTab] = useState<SettingsTab>("Account");
  const [putMeOnNotifs, setPutMeOnNotifs] = useState(true);
  const [searchMode, setSearchMode] = useState<"theme" | "favorite" | null>(null);
  const [applyingTheme, setApplyingTheme] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [importingLetterboxd, setImportingLetterboxd] = useState(false);
  const [requestLineOpen, setRequestLineOpen] = useState(false);
  const [letterboxdCsv, setLetterboxdCsv] = useState("");
  const [letterboxdFileName, setLetterboxdFileName] = useState<string | null>(null);
  const [letterboxdSummary, setLetterboxdSummary] = useState<LetterboxdImportSummary | null>(null);
  const [profileDraft, setProfileDraft] = useState<ProfileDraft>({
    username: "",
    bio: "",
    avatarUrl: "",
    favoriteFilm: null
  });

  useEffect(() => {
    if (!visible || !user) {
      return;
    }

    void getPutMeOnRequestNotificationsEnabled(user.id).then(setPutMeOnNotifs);
  }, [visible, user]);

  useEffect(() => {
    if (!visible) {
      setSearchMode(null);
      setActiveTab("Account");
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      return;
    }

    setProfileDraft({
      username: profile?.username ?? "",
      bio: profile?.bio ?? "",
      avatarUrl: profile?.avatar_url ?? "",
      favoriteFilm: favoriteFilmFromProfile(profile)
    });
  }, [profile, visible]);

  async function togglePutMeOnNotifs(next: boolean) {
    if (!user) {
      return;
    }

    setPutMeOnNotifs(next);
    await setPutMeOnRequestNotificationsEnabled(user.id, next);
  }

  async function handlePosterPick(item: TmdbSearchResult) {
    setApplyingTheme(true);
    try {
      const theme = await createPosterThemeFromTitle(item);
      await applyPosterTheme(theme);
      setSearchMode(null);
    } catch (error) {
      showError("Could not build theme", (error as Error).message);
    } finally {
      setApplyingTheme(false);
    }
  }

  async function saveProfileDraft(next: ProfileDraft, options?: { quiet?: boolean }) {
    if (!user) {
      return;
    }

    setSavingProfile(true);
    try {
      await updateUserProfile(user.id, next);
      await refreshProfile();
      if (!options?.quiet) {
        showToast("Profile updated", "Your changes are saved.");
      }
    } catch (error) {
      showError("Could not update profile", (error as Error).message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleFavoritePick(item: TmdbSearchResult) {
    const next = { ...profileDraft, favoriteFilm: item };
    setProfileDraft(next);
    setSearchMode(null);
    await saveProfileDraft(next, { quiet: true });
  }

  const profileDirty = useMemo(() => {
    const savedFavorite = favoriteFilmFromProfile(profile);
    return (
      profileDraft.username.trim() !== (profile?.username ?? "").trim() ||
      profileDraft.bio.trim() !== (profile?.bio ?? "").trim() ||
      profileDraft.avatarUrl !== (profile?.avatar_url ?? "") ||
      (profileDraft.favoriteFilm?.id ?? null) !== (savedFavorite?.id ?? null) ||
      (profileDraft.favoriteFilm?.media_type ?? null) !== (savedFavorite?.media_type ?? null)
    );
  }, [profile, profileDraft]);

  async function handleSaveProfile(options?: { quiet?: boolean }) {
    await saveProfileDraft(profileDraft, options);
  }

  function persistProfileIfDirty() {
    if (profileDirty && !savingProfile) {
      void handleSaveProfile({ quiet: true });
    }
  }

  function selectTab(tab: SettingsTab) {
    if (tab === activeTab) {
      return;
    }
    if (activeTab === "Account") {
      persistProfileIfDirty();
    }
    setActiveTab(tab);
  }

  function handleRequestClose() {
    if (searchMode) {
      setSearchMode(null);
      return;
    }
    persistProfileIfDirty();
    onClose();
  }

  async function handlePickAvatar() {
    if (!user) {
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showToast("Photo access needed", "Allow photo library access to choose a profile picture.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      mediaTypes: ["images"],
      quality: 0.85
    });

    if (result.canceled || result.assets.length === 0) {
      return;
    }

    setUploadingAvatar(true);
    try {
      const avatarUrl = await uploadProfileAvatar(user.id, result.assets[0].uri);
      setProfileDraft((current) => ({ ...current, avatarUrl }));
      await updateUserProfile(user.id, { ...profileDraft, avatarUrl });
      await refreshProfile();
    } catch (error) {
      showError("Could not update profile picture", (error as Error).message);
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function runLetterboxdImport(csv: string) {
    if (!user) {
      return;
    }

    setImportingLetterboxd(true);
    setLetterboxdSummary(null);
    try {
      const summary = await importLetterboxdRatings(user.id, csv);
      setLetterboxdSummary(summary);
      showToast("Letterboxd import finished", `${summary.imported} ratings imported. ${summary.skipped} rows were skipped.`);
    } catch (error) {
      showError("Could not import Letterboxd ratings", (error as Error).message);
    } finally {
      setImportingLetterboxd(false);
    }
  }

  async function handlePickLetterboxdFile() {
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      type: ["text/csv", "text/plain", "application/vnd.ms-excel"]
    });

    if (result.canceled || result.assets.length === 0) {
      return;
    }

    const asset = result.assets[0];
    try {
      const csv = await new File(asset.uri).text();
      setLetterboxdCsv(csv);
      setLetterboxdFileName(asset.name ?? "ratings.csv");
      setLetterboxdSummary(null);
      await runLetterboxdImport(csv);
    } catch (error) {
      showError("Could not read CSV", (error as Error).message);
    }
  }

  function showLetterboxdInstructions() {
    Alert.alert("Letterboxd import", "On Letterboxd, export your account data from Settings. Unzip the export, then choose the ratings.csv file here. Curator imports the Rating column and matches titles through TMDB.");
  }

  const activePalette =
    mode === "poster" && posterTheme
      ? posterTheme.palette
      : mode === "app" && appThemeId
        ? getPremadeAppTheme(appThemeId)?.palette ?? DEFAULT_ROLE_COLORS
        : DEFAULT_ROLE_COLORS;
  const previewPoster = posterTheme ? posterUri(posterTheme.posterPath) : null;
  const featuredThemes = useMemo(() => getFeaturedPremadeThemes(), []);
  const featuredAppThemes = useMemo(() => getFeaturedAppThemes(), []);
  const activeAppTheme = featuredAppThemes.find((entry) => entry.id === appThemeId) ?? null;
  const paletteSourceLabel =
    posterTheme?.source === "curated" ? "Curated palette" : "Generated from poster";
  const customTheme = Boolean(posterTheme || (isAppTheme && appThemeId !== DEFAULT_APP_THEME_ID));
  const themeSwatches =
    isPosterTheme && posterTheme?.swatches.length
      ? posterTheme.swatches.slice(0, 6)
      : activeAppTheme
        ? swatchesForAppTheme(activeAppTheme)
        : [];

  const accountTab = (
    <View style={styles.section}>
      <TextInput
        autoCapitalize="none"
        placeholder="Username"
        placeholderTextColor={colors.subtle}
        value={profileDraft.username}
        onChangeText={(username) => setProfileDraft((current) => ({ ...current, username }))}
        style={styles.input}
      />
      <TextInput
        multiline
        maxLength={160}
        placeholder="Bio"
        placeholderTextColor={colors.subtle}
        value={profileDraft.bio}
        onChangeText={(bio) => setProfileDraft((current) => ({ ...current, bio }))}
        style={[styles.input, styles.bioInput]}
      />
      <View style={styles.avatarPickerRow}>
        {profileDraft.avatarUrl ? (
          <Image source={{ uri: profileDraft.avatarUrl }} style={styles.avatarPreview} />
        ) : (
          <View style={[styles.avatarPreview, styles.avatarFallback]}>
            <Ionicons name="person" size={22} color={colors.muted} />
          </View>
        )}
        <View style={styles.posterCopy}>
          <Text style={styles.posterTitle}>Picture</Text>
          <Text style={styles.posterMeta}>Square crop from your library.</Text>
        </View>
        <Pressable disabled={uploadingAvatar} onPress={() => void handlePickAvatar()} style={styles.smallButton}>
          {uploadingAvatar ? (
            <ActivityIndicator color={colors.accent} size="small" />
          ) : (
            <Text style={styles.smallButtonText}>Choose</Text>
          )}
        </Pressable>
      </View>

      <View style={styles.favoriteRow}>
        {profileDraft.favoriteFilm?.poster_path ? (
          <Image
            source={{ uri: posterUri(profileDraft.favoriteFilm.poster_path) ?? undefined }}
            style={styles.favoritePoster}
          />
        ) : (
          <View style={[styles.favoritePoster, styles.favoriteFallback]}>
            <Ionicons name="film-outline" size={18} color={colors.muted} />
          </View>
        )}
        <View style={styles.posterCopy}>
          <Text style={styles.posterTitle} numberOfLines={1}>
            {profileDraft.favoriteFilm?.title ?? "Favorite film"}
          </Text>
          <Text style={styles.posterMeta}>
            {profileDraft.favoriteFilm ? `${profileDraft.favoriteFilm.year} · pinned on your profile` : "Pinned on your profile."}
          </Text>
        </View>
        {profileDraft.favoriteFilm ? (
          <Pressable
            onPress={() => {
              const next = { ...profileDraft, favoriteFilm: null };
              setProfileDraft(next);
              void saveProfileDraft(next, { quiet: true });
            }}
            style={styles.smallButton}
          >
            <Text style={styles.smallButtonText}>Clear</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => setSearchMode("favorite")} style={styles.smallButton}>
            <Text style={styles.smallButtonText}>Pick</Text>
          </Pressable>
        )}
      </View>
      {profileDraft.favoriteFilm ? (
        <Pressable onPress={() => setSearchMode("favorite")} style={styles.inlineLink}>
          <Text style={styles.resetButtonText}>Change film</Text>
        </Pressable>
      ) : null}

      {profileDirty ? (
        <Pressable
          disabled={savingProfile}
          onPress={() => void handleSaveProfile()}
          style={[styles.chooseButton, styles.chooseButtonDirty]}
        >
          {savingProfile ? (
            <ActivityIndicator color={colors.accent} size="small" />
          ) : (
            <>
              <Ionicons name="save-outline" size={16} color={colors.accent} />
              <Text style={[styles.chooseButtonText, styles.chooseButtonTextDirty]}>Save changes</Text>
            </>
          )}
        </Pressable>
      ) : null}

      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>Who can see you</Text>
        <Text style={styles.rowHint}>{WHO_CAN_SEE_YOU} To stop someone, block them from their profile.</Text>
      </View>

      <View style={styles.row}>
        <View style={styles.rowCopy}>
          <Text style={styles.rowTitle}>Blocked people</Text>
          <Text style={styles.rowHint}>See who you blocked, and unblock them.</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open blocked people"
          onPress={() => {
            onClose();
            router.push("/blocked" as Href);
          }}
          style={styles.smallButton}
        >
          <Text style={styles.smallButtonText}>Open</Text>
        </Pressable>
      </View>

      <Pressable onPress={onSignOut} style={styles.signOutRow}>
        <Ionicons name="log-out-outline" size={18} color={colors.accent} />
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        disabled={deletingAccount}
        onPress={confirmDeleteAccount}
        style={styles.deleteAccountRow}
      >
        {deletingAccount ? (
          <ActivityIndicator color={colors.muted} size="small" />
        ) : (
          <Ionicons name="trash-outline" size={16} color={colors.muted} />
        )}
        <Text style={styles.deleteAccountText}>{deletingAccount ? "Deleting account" : "Delete account"}</Text>
      </Pressable>

      <View style={styles.row}>
        <View style={styles.rowCopy}>
          <Text style={styles.rowTitle}>Contact us</Text>
          <Text selectable style={styles.rowHint}>
            {SUPPORT_EMAIL}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Email ${SUPPORT_EMAIL}`}
          onPress={() =>
            void Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() =>
              showError("No email app found", `Write to ${SUPPORT_EMAIL} from any email account.`)
            )
          }
          style={styles.smallButton}
        >
          <Text style={styles.smallButtonText}>Email</Text>
        </Pressable>
      </View>

      <View style={styles.row}>
        <View style={styles.rowCopy}>
          <Text style={styles.rowTitle}>Privacy policy</Text>
          <Text style={styles.rowHint}>What we collect, who sees it, and how to delete it.</Text>
        </View>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Open the privacy policy"
          onPress={() => void Linking.openURL(PRIVACY_URL).catch(() => undefined)}
          style={styles.smallButton}
        >
          <Text style={styles.smallButtonText}>Open</Text>
        </Pressable>
      </View>

      <View style={styles.row}>
        <View style={styles.rowCopy}>
          <Text style={styles.rowTitle}>Credits</Text>
          <Text style={styles.rowHint}>Where the film data and images come from.</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open credits"
          onPress={() => {
            onClose();
            router.push("/credits" as Href);
          }}
          style={styles.smallButton}
        >
          <Text style={styles.smallButtonText}>Open</Text>
        </Pressable>
      </View>
    </View>
  );

  const themeTab = (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>Built-in</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.featuredRow}>
        {featuredAppThemes.map((entry) => {
          const selected =
            mode === "app" ? appThemeId === entry.id : mode === "default" && entry.id === DEFAULT_APP_THEME_ID;
          return (
            <Pressable
              key={entry.id}
              onPress={() => void applyAppTheme(entry.id)}
              style={[styles.featuredChip, selected && styles.featuredChipSelected]}
            >
              <Text style={[styles.featuredChipText, selected && styles.featuredChipTextSelected]}>{entry.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={styles.sectionLabel}>From a poster</Text>
      {posterTheme ? (
        <View style={styles.row}>
          <View style={styles.posterPreview}>
            {previewPoster ? (
              <Image source={{ uri: previewPoster }} style={styles.posterImage} />
            ) : (
              <View style={[styles.posterImage, styles.posterFallback]}>
                <Ionicons name="film-outline" size={18} color={colors.muted} />
              </View>
            )}
            <View style={styles.posterCopy}>
              <Text style={styles.posterTitle} numberOfLines={2}>
                {posterTheme.title}
              </Text>
              <Text style={styles.posterMeta}>{paletteSourceLabel}</Text>
            </View>
          </View>
          <Switch
            value={isPosterTheme}
            disabled={applyingTheme}
            onValueChange={(enabled) => setMode(enabled ? "poster" : appThemeId ? "app" : "default")}
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor={colors.text}
          />
        </View>
      ) : null}

      {featuredThemes.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.featuredRow}>
          {featuredThemes.map((entry) => (
            <Pressable
              key={`${entry.mediaType}-${entry.tmdbId}`}
              disabled={applyingTheme}
              onPress={() => void handlePosterPick(premadeAsSearchResult(entry))}
              style={styles.featuredChip}
            >
              <Text style={styles.featuredChipText}>{entry.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <Pressable disabled={applyingTheme} onPress={() => setSearchMode("theme")} style={styles.chooseButton}>
        {applyingTheme ? (
          <ActivityIndicator color={colors.accent} size="small" />
        ) : (
          <>
            <Ionicons name="color-palette-outline" size={16} color={colors.accent} />
            <Text style={styles.chooseButtonText}>{posterTheme ? "Choose another movie" : "Choose a movie"}</Text>
          </>
        )}
      </Pressable>

      {themeSwatches.length > 0 ? (
        <View style={styles.extractedRow}>
          {themeSwatches.map((swatch) => (
            <View key={swatch} style={[styles.extractedSwatch, { backgroundColor: swatch }]} />
          ))}
        </View>
      ) : null}

      {customTheme ? (
        <View style={styles.roleGrid}>
          {ROLE_KEYS.map((role) => (
            <View key={role} style={styles.roleItem}>
              <View style={styles.roleCompare}>
                <View style={[styles.roleSwatch, { backgroundColor: DEFAULT_ROLE_COLORS[role] }]} />
                <Ionicons name="arrow-forward" size={10} color={colors.muted} />
                <View style={[styles.roleSwatch, { backgroundColor: activePalette[role] }]} />
              </View>
              <Text style={styles.roleLabel}>{COLOR_ROLE_LABELS[role]}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {customTheme ? (
        <Pressable onPress={() => void resetToDefaultTheme()} style={styles.resetButton}>
          <Text style={styles.resetButtonText}>Reset to Midnight</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const dataTab = (
    <>
      <View style={styles.section}>
        <View style={styles.row}>
          <View style={styles.rowCopy}>
            <Text style={styles.rowTitle}>Favorite three</Text>
            <Text style={styles.rowHint}>Redo onboarding. Your new picks are used in future film swaps.</Text>
          </View>
          <Pressable
            onPress={() => {
              onClose();
              router.push("/onboarding" as Href);
            }}
            style={styles.smallButton}
          >
            <Text style={styles.smallButtonText}>Redo</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.row}>
          <View style={styles.rowCopy}>
            <Text style={styles.rowTitle}>Put Me On requests</Text>
            <Text style={styles.rowHint}>Alert when a friend asks you for a rec.</Text>
          </View>
          <Switch
            value={putMeOnNotifs}
            onValueChange={(value) => void togglePutMeOnNotifs(value)}
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor={colors.text}
          />
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.row}>
          <View style={styles.rowCopy}>
            <Text style={styles.rowTitle}>Letterboxd ratings</Text>
            <Text style={styles.rowHint}>Pick `ratings.csv` from your export. Import starts right away.</Text>
          </View>
          <Pressable hitSlop={8} onPress={showLetterboxdInstructions} style={styles.helpButton}>
            <Ionicons accessibilityLabel="How to export from Letterboxd" name="help-circle-outline" size={20} color={colors.accent} />
          </Pressable>
        </View>

        <View style={styles.filePickerRow}>
          <Ionicons name="document-text-outline" size={22} color={colors.accent} />
          <View style={styles.posterCopy}>
            <Text style={styles.posterTitle} numberOfLines={1}>
              {letterboxdFileName ?? "No CSV selected"}
            </Text>
            <Text style={styles.posterMeta}>
              {importingLetterboxd ? "Importing…" : "Unzip the Letterboxd export first."}
            </Text>
          </View>
          <Pressable disabled={importingLetterboxd} onPress={() => void handlePickLetterboxdFile()} style={styles.smallButton}>
            {importingLetterboxd ? (
              <ActivityIndicator color={colors.accent} size="small" />
            ) : (
              <Text style={styles.smallButtonText}>{letterboxdFileName ? "Replace" : "Choose"}</Text>
            )}
          </Pressable>
        </View>

        {letterboxdSummary ? (
          <Text style={styles.rowHint}>
            Imported {letterboxdSummary.imported} of {letterboxdSummary.parsed} ratings.
            {letterboxdSummary.unmatched.length > 0
              ? ` ${letterboxdSummary.unmatched.length} could not be matched automatically.`
              : ""}
          </Text>
        ) : null}

        {letterboxdCsv.trim().length > 0 && !importingLetterboxd ? (
          <Pressable onPress={() => void runLetterboxdImport(letterboxdCsv)} style={styles.chooseButton}>
            <Ionicons name="cloud-upload-outline" size={16} color={colors.accent} />
            <Text style={styles.chooseButtonText}>Import again</Text>
          </Pressable>
        ) : null}
      </View>
    </>
  );

  return (
    <>
      <Modal animationType="slide" transparent visible={visible} onRequestClose={handleRequestClose}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={handleRequestClose} />
          <View style={[styles.sheet, searchMode && styles.sheetSearch]}>
            {searchMode ? (
              <View style={styles.searchContainer}>
                <View style={styles.searchHeader}>
                  <Pressable onPress={() => setSearchMode(null)}>
                    <Text style={styles.close}>Back</Text>
                  </Pressable>
                  <Text style={styles.searchTitle}>
                    {searchMode === "favorite" ? "Favorite film" : "Choose a movie"}
                  </Text>
                  <View style={styles.searchHeaderSpacer} />
                </View>
                <MovieSearchPanel
                  onClose={() => setSearchMode(null)}
                  subtitle={
                    searchMode === "favorite"
                      ? "Pick the movie that should anchor your profile."
                      : "Pick a poster to tint the whole app."
                  }
                  onSelect={(item) => {
                    if (searchMode === "favorite") {
                      void handleFavoritePick(item);
                    } else {
                      void handlePosterPick(item);
                    }
                  }}
                />
              </View>
            ) : (
              <View style={styles.sheetBody}>
                <View style={styles.header}>
                  <Text style={styles.title}>Settings</Text>
                  <Pressable onPress={handleRequestClose}>
                    <Text style={styles.close}>Close</Text>
                  </Pressable>
                </View>

                <View style={styles.tabRow}>
                  <ContentSubTabs
                    tabs={SETTINGS_TABS}
                    activeTab={activeTab}
                    onTabPress={selectTab}
                    tone="quiet"
                    align="start"
                  />
                </View>

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.content}
                  keyboardShouldPersistTaps="handled"
                >
                  {activeTab === "Account" ? accountTab : null}
                  {activeTab === "Theme" ? themeTab : null}
                  {activeTab === "Splash" ? (
                    <View style={styles.section}>
                      <View style={styles.row}>
                        <View style={styles.rowCopy}>
                          <Text style={styles.rowTitle}>Your lines</Text>
                          <Text style={styles.rowHint}>Every splash line you’ve collected. Tap one to play it.</Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            onClose();
                            router.push("/lines" as Href);
                          }}
                          style={styles.smallButton}
                        >
                          <Text style={styles.smallButtonText}>Open</Text>
                        </Pressable>
                      </View>
                      <View style={styles.row}>
                        <View style={styles.rowCopy}>
                          <Text style={styles.rowTitle}>Request a line</Text>
                          <Text style={styles.rowHint}>Name a film you want on the splash, and the line if you have it.</Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setRequestLineOpen(true)}
                          style={styles.smallButton}
                        >
                          <Text style={styles.smallButtonText}>Request</Text>
                        </Pressable>
                      </View>
                      <RequestLineSheet visible={requestLineOpen} onClose={() => setRequestLineOpen(false)} />
                      <SplashCustomizeSettings
                        hideHeading
                        onPlaySplash={() => {
                          handleRequestClose();
                          setTimeout(() => requestSplashReplay(), 320);
                        }}
                        onPlayQuote={(quote) => {
                          handleRequestClose();
                          setTimeout(() => requestSplashReplay({ quote }), 320);
                        }}
                      />
                    </View>
                  ) : null}
                  {activeTab === "Data" ? dataTab : null}
                </ScrollView>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

function createStyles(colors: ReturnType<typeof useTheme>["colors"]) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "flex-end"
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(0,0,0,0.72)"
    },
    sheet: {
      backgroundColor: colors.background,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      height: "88%",
      maxHeight: "88%"
    },
    sheetSearch: {
      height: "88%",
      maxHeight: "88%"
    },
    sheetBody: {
      flex: 1,
      minHeight: 0,
      paddingTop: spacing.lg
    },
    searchContainer: {
      flex: 1,
      minHeight: 0,
      padding: spacing.lg,
      paddingBottom: spacing.xl
    },
    searchHeader: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: spacing.sm
    },
    searchTitle: {
      ...type.display,
      color: colors.text,
      fontSize: 17,
      letterSpacing: 0.3
    },
    searchHeaderSpacer: {
      width: 40
    },
    content: {
      gap: 0,
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.xl * 2,
      paddingTop: spacing.md
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      paddingHorizontal: spacing.lg
    },
    title: {
      ...type.display,
      color: colors.text,
      fontSize: 22,
      letterSpacing: 0.4
    },
    close: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 15
    },
    tabRow: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      marginHorizontal: spacing.lg,
      marginTop: spacing.md
    },
    section: {
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      gap: spacing.md,
      paddingVertical: spacing.lg
    },
    sectionLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.6,
      textTransform: "uppercase"
    },
    row: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md,
      justifyContent: "space-between"
    },
    rowCopy: {
      flex: 1,
      gap: spacing.xs
    },
    rowTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16
    },
    rowHint: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 16
    },
    input: {
      ...type.ui,
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      color: colors.text,
      fontSize: 15,
      paddingHorizontal: 0,
      paddingVertical: spacing.sm
    },
    bioInput: {
      minHeight: 78,
      textAlignVertical: "top"
    },
    helpButton: {
      alignItems: "center",
      justifyContent: "center"
    },
    filePickerRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md
    },
    avatarPickerRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md
    },
    avatarPreview: {
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: 999,
      borderWidth: 1,
      height: 56,
      width: 56
    },
    avatarFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    favoriteRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md
    },
    favoritePoster: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS,
      height: 66,
      width: 44
    },
    favoriteFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    smallButton: {
      paddingHorizontal: spacing.xs,
      paddingVertical: spacing.sm
    },
    smallButtonText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 14
    },
    posterPreview: {
      alignItems: "center",
      flex: 1,
      flexDirection: "row",
      gap: spacing.sm,
      minWidth: 0
    },
    posterImage: {
      backgroundColor: colors.border,
      borderRadius: POSTER_RADIUS,
      height: 72,
      width: 48
    },
    posterFallback: {
      alignItems: "center",
      justifyContent: "center"
    },
    posterCopy: {
      flex: 1,
      gap: 2,
      minWidth: 0
    },
    posterTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15
    },
    posterMeta: {
      ...type.ui,
      color: colors.muted,
      fontSize: 12
    },
    // Same commit bar as Send and the friend profile: hairline rule, accent text, no fill.
    chooseButton: {
      alignItems: "center",
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "center",
      minHeight: 48,
      paddingVertical: spacing.md
    },
    chooseButtonDirty: {
      borderTopColor: colors.accent
    },
    chooseButtonText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 15
    },
    chooseButtonTextDirty: {
      color: colors.accent
    },
    featuredRow: {
      gap: spacing.lg,
      paddingVertical: spacing.xs
    },
    featuredChip: {
      borderBottomColor: "transparent",
      borderBottomWidth: 2,
      paddingBottom: 6,
      paddingTop: spacing.xs
    },
    featuredChipSelected: {
      borderBottomColor: colors.accent
    },
    featuredChipText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 13
    },
    featuredChipTextSelected: {
      color: colors.text
    },
    extractedRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm
    },
    extractedSwatch: {
      borderColor: colors.border,
      borderRadius: 999,
      borderWidth: 1,
      height: 24,
      width: 24
    },
    roleGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm
    },
    roleItem: {
      gap: spacing.xs,
      width: "31%"
    },
    roleCompare: {
      alignItems: "center",
      flexDirection: "row",
      gap: 4,
      justifyContent: "center"
    },
    roleSwatch: {
      borderColor: colors.border,
      borderRadius: 999,
      borderWidth: 1,
      height: 18,
      width: 18
    },
    roleLabel: {
      ...type.ui,
      color: colors.muted,
      fontSize: 11,
      textAlign: "center"
    },
    resetButton: {
      alignItems: "center",
      paddingVertical: spacing.xs
    },
    inlineLink: {
      alignSelf: "flex-start"
    },
    resetButtonText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 13
    },
    signOutRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "center",
      paddingVertical: spacing.sm
    },
    signOutText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 15
    },
    deleteAccountRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      justifyContent: "center",
      paddingVertical: spacing.sm
    },
    deleteAccountText: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13
    }
  });
}
