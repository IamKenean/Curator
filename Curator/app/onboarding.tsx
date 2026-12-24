import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Image } from "expo-image";
import {
  Animated,
  Easing,
  LayoutAnimation,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  useWindowDimensions,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "../src/components/AppText";
import { HouseLights } from "../src/components/HouseLights";
import { SearchField } from "../src/components/SearchField";
import { UserAvatar } from "../src/components/UserAvatar";
import { joinFilmSwapWithPicks } from "../src/lib/filmSwaps";
import { completeOnboarding, getOnboardingFilmGrid, ONBOARDING_PICK_COUNT, slimPick } from "../src/lib/onboarding";
import { searchUsers } from "../src/lib/social";
import { searchTmdb } from "../src/lib/tmdb";
import { useAuth } from "../src/providers/AuthProvider";
import { useTheme } from "../src/providers/ThemeProvider";
import type { ColorScheme } from "../src/theme/colorSchemes";
import { POSTER_ASPECT, POSTER_RADIUS, posterBaseUrl, spacing, type } from "../src/theme";
import type { TmdbSearchResult, UserProfile } from "../src/types";
import { showError, showToast } from "../src/components/Toast";

type Step = "picks" | "referrer";

const GRID_COLUMNS = 3;
const GRID_GAP = spacing.sm;
/** Podium order on screen: #2, #1, #3. */
const PODIUM_ORDER = [1, 0, 2];
const PODIUM_WIDTHS = [86, 68, 68];
/** Compact hand cards — leave breathing room around the cover art. */
const HAND_POSTER_WIDTH = 78;
const HAND_GAP = spacing.lg;

function filmKey(item: Pick<TmdbSearchResult, "id" | "media_type">) {
  return `${item.media_type}-${item.id}`;
}

function posterUri(item: TmdbSearchResult | undefined) {
  return item?.poster_path ? `${posterBaseUrl}${item.poster_path}` : undefined;
}

function moreFilmsLabel(remaining: number) {
  if (remaining <= 0) {
    return "Deal hand";
  }
  return remaining === 1 ? "Add 1 more film" : `Add ${remaining} more films`;
}

export default function OnboardingScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const swapMode = mode === "swap";
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const contentWidth = width - spacing.lg * 2;
  const tileWidth = (contentWidth - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS;

  // SearchField forwards a TextInput; keep the ref loosely typed for RN's TextInputType quirks.
  const searchRef = useRef<any>(null);
  const dealProgress = useRef(new Animated.Value(0)).current;

  const [step, setStep] = useState<Step>("picks");
  // Swap mode starts from the current hand so changing one film is one tap.
  const [picks, setPicks] = useState<TmdbSearchResult[]>(() => profile?.swap_picks?.slice(0, ONBOARDING_PICK_COUNT) ?? []);
  const [grid, setGrid] = useState<TmdbSearchResult[]>([]);
  const [gridLoading, setGridLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TmdbSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [referrerQuery, setReferrerQuery] = useState("");
  const [referrerResults, setReferrerResults] = useState<UserProfile[]>([]);
  const [referrer, setReferrer] = useState<UserProfile | null>(null);
  const [introduce, setIntroduce] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dealing, setDealing] = useState(false);

  const pickKeys = useMemo(() => new Set(picks.map(filmKey)), [picks]);
  const picksComplete = picks.length === ONBOARDING_PICK_COUNT;
  const remaining = ONBOARDING_PICK_COUNT - picks.length;

  useEffect(() => {
    let active = true;
    getOnboardingFilmGrid()
      .then((items) => {
        if (active) {
          setGrid(items);
        }
      })
      .catch(() => {
        if (active) {
          setGrid([]);
        }
      })
      .finally(() => {
        if (active) {
          setGridLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    const handle = setTimeout(() => {
      searchTmdb(trimmed)
        .then((items) => {
          if (active) {
            setResults(items.filter((item) => item.poster_path));
          }
        })
        .catch(() => {
          if (active) {
            setResults([]);
          }
        })
        .finally(() => {
          if (active) {
            setSearching(false);
          }
        });
    }, 350);

    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [query]);

  useEffect(() => {
    if (!user) {
      return;
    }

    let active = true;
    const trimmed = referrerQuery.trim();
    if (trimmed.length < 2) {
      setReferrerResults([]);
      return;
    }

    const handle = setTimeout(() => {
      searchUsers(trimmed, user.id)
        .then((items) => {
          if (active) {
            setReferrerResults(items);
          }
        })
        .catch(() => {
          if (active) {
            setReferrerResults([]);
          }
        });
    }, 300);

    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [referrerQuery, user]);

  function focusSearch() {
    searchRef.current?.focus();
  }

  function togglePick(item: TmdbSearchResult) {
    const key = filmKey(item);
    if (pickKeys.has(key)) {
      void Haptics.selectionAsync();
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setPicks((current) => current.filter((pick) => filmKey(pick) !== key));
      return;
    }

    if (picks.length >= ONBOARDING_PICK_COUNT) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    void Haptics.selectionAsync();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPicks((current) => [...current, item]);
    setQuery("");
  }

  function removePick(item: TmdbSearchResult) {
    void Haptics.selectionAsync();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPicks((current) => current.filter((pick) => filmKey(pick) !== filmKey(item)));
  }

  async function finish() {
    if (!user || saving) {
      return;
    }

    setSaving(true);
    try {
      const result = await completeOnboarding({ userId: user.id, picks, referrer, introduce });
      await refreshProfile();
      if (referrer && result.referrerAdded) {
        showToast("You're in", `You and @${referrer.username} are now friends.`);
      }
      // Home, so the feed fills on first open (with starter friends if they said yes).
      router.replace("/(tabs)" as Href);
    } catch (error) {
      showError("Could not finish setup", (error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function commitSwap() {
    if (!user) {
      return;
    }

    setSaving(true);
    try {
      await joinFilmSwapWithPicks(user.id, picks.map(slimPick));
      // Don't replace("/(tabs)") — that remounts Home and looks like a full reload.
      // Join was opened with push, so back restores the existing Home instance.
      void refreshProfile();
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace("/(tabs)" as Href);
      }
    } catch (error) {
      setDealing(false);
      dealProgress.setValue(0);
      showError("Could not join the swap", (error as Error).message);
      setSaving(false);
    }
  }

  function playDealAnimation() {
    if (!user || saving || dealing || !picksComplete) {
      return;
    }

    setDealing(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    dealProgress.setValue(0);

    Animated.sequence([
      Animated.timing(dealProgress, {
        toValue: 1,
        duration: 780,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true
      })
    ]).start(({ finished }) => {
      if (finished) {
        void commitSwap();
      } else {
        setDealing(false);
        dealProgress.setValue(0);
      }
    });
  }

  function handSlotStyle(index: number) {
    const slotSpan = HAND_POSTER_WIDTH + HAND_GAP;
    const towardCenter = (1 - index) * slotSpan;

    return {
      transform: [
        {
          translateX: dealProgress.interpolate({
            inputRange: [0, 0.45, 1],
            outputRange: [0, towardCenter * 0.92, towardCenter]
          })
        },
        {
          scaleX: dealProgress.interpolate({
            inputRange: [0, 0.42, 0.58, 1],
            outputRange: [1, 0.08, 0.08, 1]
          })
        },
        {
          scale: dealProgress.interpolate({
            inputRange: [0, 0.45, 1],
            outputRange: [1, 0.94, 0.88]
          })
        }
      ],
      opacity: dealProgress.interpolate({
        inputRange: [0, 0.85, 1],
        outputRange: [1, 1, 0.35]
      }),
      zIndex: index === 1 ? 3 : 1
    };
  }

  function renderStepDots(active: number) {
    return (
      <View style={styles.dots}>
        {[0, 1].map((index) => (
          <View key={index} style={[styles.dot, index === active && styles.dotActive]} />
        ))}
      </View>
    );
  }

  function renderPodium() {
    return (
      <View style={styles.podium}>
        {PODIUM_ORDER.map((pickIndex) => {
          const pick = picks[pickIndex];
          const uri = posterUri(pick);
          const slotWidth = PODIUM_WIDTHS[pickIndex];
          return (
            <Pressable
              key={pickIndex}
              disabled={!pick}
              onPress={() => pick && togglePick(pick)}
              accessibilityLabel={pick ? `Number ${pickIndex + 1}, ${pick.title}. Tap to remove.` : `Empty slot ${pickIndex + 1}`}
              style={styles.podiumSlot}
            >
              {uri ? (
                <Image source={{ uri }} style={[styles.podiumPoster, { width: slotWidth }]} />
              ) : (
                <View style={[styles.podiumPoster, styles.emptySlot, { width: slotWidth }]} />
              )}
              <Text style={[styles.podiumRank, pick && styles.podiumRankFilled]}>{pickIndex + 1}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  function renderSwapHand() {
    return (
      <View style={styles.swapHandBlock}>
        <Text style={styles.handHeading}>
          Your hand · {picks.length}/{ONBOARDING_PICK_COUNT}
        </Text>
        <View style={styles.handSlots}>
          {[0, 1, 2].map((index) => {
            const pick = picks[index];
            const uri = posterUri(pick);

            return (
              <Animated.View key={index} style={[styles.handSlot, handSlotStyle(index)]}>
                {pick && uri ? (
                  <View style={styles.handPosterWrap}>
                    <Image source={{ uri }} style={styles.handPoster} />
                    {!dealing ? (
                      <Pressable
                        hitSlop={8}
                        accessibilityLabel={`Remove ${pick.title}`}
                        onPress={() => removePick(pick)}
                        style={styles.removeBtn}
                      >
                        <Ionicons name="close" size={12} color={colors.text} />
                      </Pressable>
                    ) : null}
                  </View>
                ) : (
                  <Pressable
                    accessibilityLabel="Add film"
                    disabled={dealing}
                    onPress={focusSearch}
                    style={({ pressed }) => [styles.addTile, pressed && styles.pressed]}
                  >
                    <Ionicons name="add" size={20} color={colors.muted} />
                    <Text style={styles.addTileText}>Add film</Text>
                  </Pressable>
                )}
              </Animated.View>
            );
          })}
        </View>
      </View>
    );
  }

  function renderTile(item: TmdbSearchResult, options?: { inHand?: boolean }) {
    const key = filmKey(item);
    const order = picks.findIndex((pick) => filmKey(pick) === key);
    const selected = order >= 0;
    const inHand = options?.inHand ?? selected;
    const dimmed = !swapMode && !selected && picksComplete;

    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={inHand ? `${item.title}, in your hand` : item.title}
        accessibilityState={{ selected: inHand }}
        disabled={swapMode && inHand}
        onPress={() => {
          if (swapMode && inHand) {
            return;
          }
          togglePick(item);
        }}
        style={[styles.tile, { width: tileWidth }, dimmed && styles.tileDimmed, swapMode && inHand && styles.tileInHand]}
      >
        <Image
          source={{ uri: posterUri(item) }}
          style={[styles.tilePoster, !swapMode && selected && styles.tilePosterSelected]}
        />
        {swapMode && inHand ? (
          <View style={styles.inHandBadge}>
            <Text style={styles.inHandBadgeText}>In your hand</Text>
          </View>
        ) : selected ? (
          <View style={styles.tileBadge}>
            <Text style={styles.tileBadgeText}>{order + 1}</Text>
          </View>
        ) : null}
      </Pressable>
    );
  }

  if (step === "referrer") {
    return (
      <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
        <View style={styles.topBar}>
          <Pressable hitSlop={12} onPress={() => setStep("picks")} accessibilityLabel="Back to your picks">
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.wordmark}>Curator</Text>
          {renderStepDots(1)}
        </View>

        <ScrollView contentContainerStyle={styles.referrerContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Who sent you?</Text>

          {referrer ? (
            <Pressable onPress={() => setReferrer(null)} style={styles.referrerChosen}>
              <UserAvatar user={referrer} size={44} />
              <Text style={styles.referrerName}>@{referrer.username}</Text>
              <Ionicons name="close" size={18} color={colors.muted} />
            </Pressable>
          ) : (
            <View style={styles.referrerSearch}>
              <SearchField
                autoCapitalize="none"
                autoCorrect={false}
                autoFocus
                placeholder="Username"
                value={referrerQuery}
                onChangeText={setReferrerQuery}
              />
              {referrerResults.map((candidate) => (
                <Pressable
                  key={candidate.id}
                  onPress={() => {
                    setReferrer(candidate);
                    setReferrerQuery("");
                  }}
                  style={({ pressed }) => [styles.referrerRow, pressed && styles.pressed]}
                >
                  <UserAvatar user={candidate} size={32} />
                  <Text style={styles.referrerName}>@{candidate.username}</Text>
                </Pressable>
              ))}
              {referrerQuery.trim().length >= 2 && referrerResults.length === 0 ? (
                <Text style={styles.empty}>No one by that name.</Text>
              ) : null}
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <View style={styles.introduce}>
            <View style={styles.introduceCopy}>
              <Text style={styles.introduceTitle}>Introduce me</Text>
              <Text style={styles.introduceBody}>
                {introduce
                  ? "Everyone on Curator sees your username and three films in a request for picks. You swap films with a stranger, and get a few active people as friends if you have none."
                  : "No public request, no film swap, no added friends. You can do each one later."}
              </Text>
            </View>
            <Switch
              accessibilityLabel="Introduce me to people on Curator"
              value={introduce}
              disabled={saving}
              onValueChange={setIntroduce}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor={colors.text}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => void finish()}
            style={({ pressed }) => [
              styles.bwBtn,
              styles.bwBtnPrimary,
              saving && styles.bwBtnDisabled,
              pressed && !saving && styles.bwBtnPressed
            ]}
          >
            <Text style={styles.bwBtnPrimaryText}>
              {saving ? "Setting up..." : referrer ? "Add & finish" : "Finish"}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const showingSearch = query.trim().length >= 2;
  const libraryTiles = swapMode ? grid.filter((item) => !pickKeys.has(filmKey(item))) : grid;
  const tiles = showingSearch ? results : libraryTiles;
  const loadingTiles = showingSearch ? searching : gridLoading;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.topBar}>
        {swapMode ? (
          <Pressable hitSlop={12} disabled={saving || dealing} onPress={() => router.back()} accessibilityLabel="Close">
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
        ) : (
          <View style={styles.topBarSpacer} />
        )}
        <Text style={styles.wordmark}>{swapMode ? "Film swap" : "Curator"}</Text>
        {swapMode ? <View style={styles.topBarSpacer} /> : renderStepDots(0)}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        stickyHeaderIndices={[1]}
        showsVerticalScrollIndicator={false}
      >
        {swapMode ? (
          renderSwapHand()
        ) : (
          <View style={styles.hero}>
            <Text style={styles.title}>Your top three</Text>
            <Text style={styles.line}>The three you'd defend to anyone.</Text>
            {renderPodium()}
          </View>
        )}

        <View style={styles.sticky}>
          <SearchField
            ref={searchRef}
            placeholder="Search films"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            editable={!dealing}
          />
        </View>

        {swapMode && !showingSearch ? <Text style={styles.blockLabel}>From your library</Text> : null}
        {swapMode && showingSearch ? <Text style={styles.blockLabel}>Search results</Text> : null}

        {loadingTiles ? <HouseLights /> : null}
        {!loadingTiles && tiles.length === 0 ? (
          <Text style={styles.empty}>
            {showingSearch ? "No matches." : swapMode ? "Search for a film to start." : "Search for a film to start."}
          </Text>
        ) : null}

        <View style={styles.grid}>
          {tiles.map((item) => renderTile(item, { inHand: pickKeys.has(filmKey(item)) }))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {swapMode ? (
          <Pressable
            accessibilityRole="button"
            disabled={saving || dealing}
            onPress={() => {
              if (!picksComplete) {
                focusSearch();
                return;
              }
              playDealAnimation();
            }}
            style={({ pressed }) => [
              styles.bwBtn,
              picksComplete ? styles.bwBtnPrimary : styles.bwBtnSecondary,
              (saving || dealing) && styles.bwBtnDisabled,
              pressed && !saving && !dealing && styles.bwBtnPressed
            ]}
          >
            <Text style={picksComplete ? styles.bwBtnPrimaryText : styles.bwBtnSecondaryText}>
              {saving || dealing ? "Dealing..." : moreFilmsLabel(remaining)}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            disabled={!picksComplete || saving}
            onPress={() => setStep("referrer")}
            style={({ pressed }) => [
              styles.bwBtn,
              picksComplete ? styles.bwBtnPrimary : styles.bwBtnSecondary,
              (!picksComplete || saving) && styles.bwBtnDisabled,
              pressed && picksComplete && !saving && styles.bwBtnPressed
            ]}
          >
            <Text style={picksComplete ? styles.bwBtnPrimaryText : styles.bwBtnSecondaryText}>
              {!picksComplete ? `${remaining} to go` : "Next"}
            </Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors: ColorScheme) {
  return StyleSheet.create({
    safe: {
      backgroundColor: colors.background,
      flex: 1
    },
    pressed: {
      opacity: 0.8
    },
    topBar: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm
    },
    topBarSpacer: {
      width: 22
    },
    wordmark: {
      ...type.display,
      color: colors.text,
      fontSize: 12,
      letterSpacing: 4,
      textTransform: "uppercase"
    },
    dots: {
      flexDirection: "row",
      gap: 4,
      width: 22
    },
    dot: {
      backgroundColor: colors.border,
      borderRadius: 3,
      height: 6,
      width: 6
    },
    dotActive: {
      backgroundColor: colors.accent,
      width: 12
    },
    content: {
      gap: spacing.md,
      paddingBottom: spacing.xl,
      paddingHorizontal: spacing.lg
    },
    hero: {
      alignItems: "center",
      gap: spacing.xs,
      paddingTop: spacing.sm
    },
    title: {
      ...type.display,
      color: colors.text,
      fontSize: 30,
      lineHeight: 34,
      textAlign: "center"
    },
    line: {
      ...type.quote,
      color: colors.muted,
      fontSize: 15,
      lineHeight: 20,
      textAlign: "center"
    },
    podium: {
      alignItems: "flex-end",
      flexDirection: "row",
      gap: spacing.md,
      justifyContent: "center",
      paddingTop: spacing.md
    },
    podiumSlot: {
      alignItems: "center",
      gap: spacing.xs
    },
    podiumPoster: {
      aspectRatio: 1 / POSTER_ASPECT,
      backgroundColor: colors.card,
      borderRadius: POSTER_RADIUS
    },
    emptySlot: {
      borderColor: colors.border,
      borderStyle: "dashed",
      borderWidth: 1
    },
    podiumRank: {
      ...type.display,
      color: colors.border,
      fontSize: 14
    },
    podiumRankFilled: {
      color: colors.accent
    },
    swapHandBlock: {
      gap: spacing.md,
      paddingTop: spacing.sm
    },
    handHeading: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 15,
      letterSpacing: 0.2
    },
    handSlots: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: HAND_GAP,
      justifyContent: "center",
      minHeight: HAND_POSTER_WIDTH * POSTER_ASPECT,
      paddingVertical: spacing.md
    },
    handSlot: {
      width: HAND_POSTER_WIDTH
    },
    handPosterWrap: {
      position: "relative"
    },
    handPoster: {
      aspectRatio: 1 / POSTER_ASPECT,
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderWidth: 1,
      width: HAND_POSTER_WIDTH
    },
    removeBtn: {
      alignItems: "center",
      backgroundColor: "rgba(0,0,0,0.62)",
      borderRadius: 10,
      height: 20,
      justifyContent: "center",
      position: "absolute",
      right: 4,
      top: 4,
      width: 20
    },
    addTile: {
      alignItems: "center",
      aspectRatio: 1 / POSTER_ASPECT,
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: POSTER_RADIUS,
      borderStyle: "dashed",
      borderWidth: 1,
      gap: spacing.xs,
      justifyContent: "center",
      width: HAND_POSTER_WIDTH
    },
    addTileText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 10,
    },
    blockLabel: {
      ...type.display,
      color: colors.muted,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase"
    },
    sticky: {
      backgroundColor: colors.background,
      paddingBottom: spacing.xs,
      paddingTop: spacing.sm
    },
    empty: {
      ...type.ui,
      color: colors.muted,
      fontSize: 13,
      paddingVertical: spacing.lg,
      textAlign: "center"
    },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: GRID_GAP
    },
    tile: {
      position: "relative"
    },
    tileDimmed: {
      opacity: 0.35
    },
    tileInHand: {
      opacity: 0.72
    },
    tilePoster: {
      aspectRatio: 1 / POSTER_ASPECT,
      backgroundColor: colors.card,
      borderRadius: POSTER_RADIUS,
      width: "100%"
    },
    tilePosterSelected: {
      borderColor: colors.accent,
      borderWidth: 2
    },
    tileBadge: {
      alignItems: "center",
      backgroundColor: colors.accent,
      borderRadius: 11,
      height: 22,
      justifyContent: "center",
      position: "absolute",
      right: 6,
      top: 6,
      width: 22
    },
    tileBadgeText: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 12
    },
    inHandBadge: {
      backgroundColor: "rgba(0,0,0,0.72)",
      borderRadius: 999,
      left: spacing.xs,
      paddingHorizontal: 8,
      paddingVertical: 2,
      position: "absolute",
      top: spacing.xs
    },
    inHandBadgeText: {
      ...type.uiMedium,
      color: "#fff",
      fontSize: 9,
    },
    footer: {
      gap: spacing.xs,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm
    },
    /** Same language as RecommendationActionModal ("Put on you") — black/white, not accent ovals. */
    bwBtn: {
      alignItems: "center",
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      justifyContent: "center",
      minHeight: 52,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    bwBtnPrimary: {
      backgroundColor: "transparent"
    },
    bwBtnSecondary: {
      backgroundColor: "transparent"
    },
    bwBtnPressed: {
      opacity: 0.86
    },
    bwBtnDisabled: {
      opacity: 0.4
    },
    bwBtnPrimaryText: {
      ...type.uiMedium,
      color: colors.accent,
      fontSize: 15
    },
    bwBtnSecondaryText: {
      ...type.uiMedium,
      color: colors.muted,
      fontSize: 15
    },
    introduce: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md,
      paddingBottom: spacing.md
    },
    introduceCopy: {
      flex: 1,
      gap: spacing.xs
    },
    introduceTitle: {
      ...type.uiMedium,
      color: colors.text,
      fontSize: 16
    },
    introduceBody: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    referrerContent: {
      gap: spacing.lg,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xl
    },
    referrerSearch: {
      gap: spacing.xs
    },
    referrerChosen: {
      alignItems: "center",
      backgroundColor: colors.card,
      borderColor: colors.accent,
      borderRadius: 14,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.md,
      padding: spacing.md
    },
    referrerRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md,
      paddingVertical: spacing.sm
    },
    referrerName: {
      ...type.uiMedium,
      color: colors.text,
      flex: 1,
      fontSize: 16
    }
  });
}
