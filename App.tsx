import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';

WebBrowser.maybeCompleteAuthSession();

type Screen = 'welcome' | 'login' | 'signup';

const topics = [
  {
    id: 'capitals',
    label: 'Capitals',
    icon: '🏛️',
  },
  {
    id: 'flags',
    label: 'Flags',
    icon: '🚩',
  },
  {
    id: 'maps-borders',
    label: 'Maps & borders',
    icon: '🗺️',
  },
  {
    id: 'countries-people',
    label: 'Countries & people',
    icon: '👥',
  },
  {
    id: 'rivers-mountains',
    label: 'Rivers & mountains',
    icon: '⛰️',
  },
  {
    id: 'solar-system',
    label: 'Solar system',
    icon: '🪐',
  },
  {
    id: 'chemical-elements',
    label: 'Chemical elements',
    icon: '⚗️',
  },
  {
    id: 'world-landmarks',
    label: 'World landmarks',
    icon: '🗼',
  },
] as const;

type TopicId = (typeof topics)[number]['id'];

function getSavedTopics(value: unknown): TopicId[] {
  if (!Array.isArray(value)) return [];

  const savedTopicIds = new Set(
    value.filter((topicId): topicId is string => typeof topicId === 'string')
  );
  return topics
    .filter((topic) => savedTopicIds.has(topic.id))
    .map((topic) => topic.id);
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('welcome');
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setMessage(error.message);
        setSession(data.session);
      })
      .catch((error: unknown) => {
        if (active) {
          setMessage(
            error instanceof Error ? error.message : 'Could not load your session.'
          );
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
    setLoading(true);
    setMessage('');
    try {
      // const redirectTo = Linking.createURL('auth/callback');
      // const redirectTo = Linking.createURL('auth/callback', { scheme: 'exp' });
      const redirectTo ='exp://192.168.43.8:8081/--/auth/callback';
      console.log('OAuth redirectTo:', redirectTo);
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      });
      if (error) throw error;
      if (!data.url) throw new Error('Could not start Google sign-in.');

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type === 'cancel') return;
      if (result.type !== 'success') {
        throw new Error(
          `Google did not return to the app. Add ${redirectTo} to Supabase Auth > URL Configuration > Redirect URLs.`
        );
      }

      const { queryParams } = Linking.parse(result.url);
      const authError = queryParams?.error_description ?? queryParams?.error;
      if (typeof authError === 'string') throw new Error(authError);

      const code = queryParams?.code;
      if (typeof code !== 'string') {
        throw new Error(
          `No authorization code returned. Check that ${redirectTo} is allowed in Supabase Auth > URL Configuration > Redirect URLs.`
        );
      }

      const { error: exchangeError } =
        await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) throw exchangeError;
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Google sign-in failed. Try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    setLoading(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.signOut();
      if (error) setMessage(error.message);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not log out. Try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator color="#5b45ed" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
          {!session ? <Brand /> : null}
          {session ? (
            <CategoryPage
              key={session.user.id}
              loading={loading}
              message={message}
              onSignOut={signOut}
              initialSelection={getSavedTopics(
                session.user.user_metadata.selected_topics
              )}
            />
          ) : screen === 'welcome' ? (
            <>
              <WelcomeIllustration />
              <Text style={styles.title}>Five minutes a day{'\n'}to know the world.</Text>
              <Text style={styles.description}>
                Bite-sized fact stories and a quick quiz, with reviews timed so facts stick.
              </Text>
              <View style={styles.actions}>
                <ActionButton
                  label="Get started"
                  onPress={() => {
                    setMessage('');
                    setScreen('signup');
                  }}
                />
                <ActionButton
                  label="Log In"
                  variant="secondary"
                  onPress={() => {
                    setMessage('');
                    setScreen('login');
                  }}
                />
              </View>
            </>
          ) : (
            <View style={styles.form}>
              <Text style={styles.title}>
                {screen === 'signup' ? 'Create your account' : 'Welcome back'}
              </Text>
              <Text style={styles.description}>
                {screen === 'signup'
                  ? 'Create your account with Google and start learning every day.'
                  : 'Continue with Google. New users will get an account automatically.'}
              </Text>
              <ActionButton
                label={
                  screen === 'signup' ? 'Sign up with Google' : 'Continue with Google'
                }
                loading={loading}
                onPress={signInWithGoogle}
              />
              {message ? <Text style={styles.error}>{message}</Text> : null}
              <Pressable
                onPress={() => {
                  setMessage('');
                  setScreen(screen === 'signup' ? 'login' : 'signup');
                }}
                style={styles.textButton}
              >
                <Text style={styles.switchText}>
                  {screen === 'signup'
                    ? 'Already have an account? Log in'
                    : 'New here? Create an account'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMessage('');
                  setScreen('welcome');
                }}
                style={styles.backButton}
              >
                <Text style={styles.backText}>Back</Text>
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function CategoryPage({
  loading,
  message,
  onSignOut,
  initialSelection,
}: {
  loading: boolean;
  message: string;
  onSignOut: () => void;
  initialSelection: TopicId[];
}) {
  const [selectedTopics, setSelectedTopics] = useState(initialSelection);
  const [savingTopics, setSavingTopics] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  const toggleTopic = (topicId: TopicId) => {
    setSaveMessage('');
    setSelectedTopics((current) =>
      current.includes(topicId)
        ? current.filter((selected) => selected !== topicId)
        : [...current, topicId]
    );
  };

  const saveTopics = async () => {
    if (selectedTopics.length < 3) {
      setSaveMessage('Pick at least 3 topics to continue.');
      return;
    }

    setSavingTopics(true);
    setSaveMessage('');
    try {
      const { error } = await supabase.auth.updateUser({
        data: { selected_topics: selectedTopics },
      });
      if (error) throw error;
      setSaveMessage('Your topics have been saved.');
    } catch (error) {
      setSaveMessage(
        error instanceof Error ? error.message : 'Could not save your topics.'
      );
    } finally {
      setSavingTopics(false);
    }
  };

  return (
    <View style={styles.categoryPage}>
      <View style={styles.progressHeader}>
        <Text style={styles.progressBack}>‹</Text>
        <View style={styles.progressBars}>
          {[0, 1, 2, 3].map((step) => (
            <View
              key={step}
              style={[styles.progressBar, step === 0 && styles.progressBarActive]}
            />
          ))}
        </View>
      </View>
      <Text style={styles.categoryTitle}>What are you curious about?</Text>
      <Text style={styles.categoryDescription}>
        Pick at least 3. We'll use these and a short quiz to set your starting level.
      </Text>
      <View style={styles.topicList}>
        {topics.map((topic) => {
          const selected = selectedTopics.includes(topic.id);
          return (
            <Pressable
              key={topic.id}
              accessibilityLabel={topic.label}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => toggleTopic(topic.id)}
              style={({ pressed }) => [
                styles.topicChip,
                selected && styles.selectedTopicChip,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.topicIcon}>{topic.icon}</Text>
              <Text
                style={[
                  styles.topicLabel,
                  selected && styles.selectedTopicLabel,
                ]}
              >
                {topic.label}
              </Text>
              {selected ? <Text style={styles.topicCheck}>✓</Text> : null}
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.topicCount}>
        {selectedTopics.length} {selectedTopics.length === 1 ? 'topic' : 'topics'} picked
      </Text>
      {message || saveMessage ? (
        <Text style={styles.error}>{message || saveMessage}</Text>
      ) : null}
      <ActionButton
        disabled={selectedTopics.length < 3}
        label={savingTopics ? 'Saving...' : 'Continue'}
        loading={savingTopics}
        onPress={saveTopics}
      />
      <Pressable
        accessibilityRole="button"
        disabled={loading || savingTopics}
        onPress={onSignOut}
        style={[styles.logoutButton, (loading || savingTopics) && styles.disabled]}
      >
        <Text style={styles.logoutText}>{loading ? 'Logging out...' : 'Log out'}</Text>
      </Pressable>
    </View>
  );
}

function Brand() {
  return (
    <View style={styles.brand}>
      <View style={styles.brandIcon}>
        <View style={styles.brandDot} />
      </View>
      <Text style={styles.brandName}>tidbit</Text>
    </View>
  );
}

function WelcomeIllustration() {
  return (
    <View style={styles.illustration}>
      <View style={styles.orbit} />
      <View style={[styles.storyCard, styles.leftStory]}>
        <Text style={styles.storyEmoji}>🇷🇴</Text>
        <Text style={styles.storyLabel}>CULTURE</Text>
      </View>
      <View style={[styles.storyCard, styles.rightStory]}>
        <Text style={styles.storyEmoji}>🗺️</Text>
        <Text style={styles.storyLabel}>WORLD</Text>
      </View>
      <View style={styles.featureCard}>
        <View style={styles.planet}>
          <View style={styles.planetStripe} />
          <View style={[styles.planetStripe, styles.planetStripeBottom]} />
        </View>
        <Text style={styles.spaceLabel}>SPACE</Text>
        <Text style={styles.fact}>A day on Venus lasts longer than its year.</Text>
      </View>
      <View style={[styles.sparkle, styles.sparkleOne]} />
      <View style={[styles.sparkle, styles.sparkleTwo]} />
      <View style={[styles.sparkle, styles.sparkleThree]} />
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  loading?: boolean;
  disabled?: boolean;
}) {
  const secondary = variant === 'secondary';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={loading || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        pressed && styles.pressed,
        (loading || disabled) && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={secondary ? '#211e39' : '#ffffff'} />
      ) : (
        <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f0eff3',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0eff3',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 420,
    minHeight: 560,
    paddingHorizontal: 24,
    paddingTop: 38,
    paddingBottom: 28,
    alignItems: 'center',
    backgroundColor: '#f8f8fc',
    shadowColor: '#25213f',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  brand: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandIcon: {
    width: 20,
    height: 20,
    borderRadius: 6,
    backgroundColor: '#5d46ed',
  },
  brandDot: {
    position: 'absolute',
    right: -3,
    top: -3,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#ffc842',
  },
  brandName: {
    color: '#17152e',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  illustration: {
    height: 244,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginBottom: 10,
  },
  orbit: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 100,
    backgroundColor: '#eeebff',
  },
  storyCard: {
    position: 'absolute',
    top: 38,
    width: 102,
    height: 130,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    shadowColor: '#292543',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  leftStory: {
    left: 12,
    transform: [{ rotate: '-12deg' }],
  },
  rightStory: {
    right: 12,
    transform: [{ rotate: '11deg' }],
  },
  storyEmoji: {
    fontSize: 38,
  },
  storyLabel: {
    marginTop: 12,
    color: '#67647f',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  featureCard: {
    zIndex: 1,
    width: 148,
    minHeight: 150,
    padding: 12,
    alignItems: 'flex-start',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    shadowColor: '#292543',
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
    transform: [{ rotate: '-3deg' }],
  },
  planet: {
    alignSelf: 'center',
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f2c56e',
  },
  planetStripe: {
    position: 'absolute',
    width: 48,
    height: 9,
    top: 12,
    backgroundColor: '#e8b85d',
  },
  planetStripeBottom: {
    top: 29,
    backgroundColor: '#e8b85d',
  },
  spaceLabel: {
    marginTop: 10,
    color: '#77748e',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1,
  },
  fact: {
    marginTop: 5,
    color: '#201d39',
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '800',
  },
  sparkle: {
    position: 'absolute',
    width: 9,
    height: 9,
    borderRadius: 3,
    backgroundColor: '#ffc842',
  },
  sparkleOne: {
    left: 30,
    top: 28,
    transform: [{ rotate: '15deg' }],
  },
  sparkleTwo: {
    right: 18,
    bottom: 32,
    backgroundColor: '#ff8b24',
    transform: [{ rotate: '25deg' }],
  },
  sparkleThree: {
    left: 20,
    bottom: 24,
    backgroundColor: '#c9bdff',
    transform: [{ rotate: '-20deg' }],
  },
  title: {
    marginTop: 8,
    color: '#1e1b36',
    fontSize: 24,
    lineHeight: 27,
    fontWeight: '800',
    letterSpacing: -0.8,
    textAlign: 'center',
  },
  description: {
    marginTop: 12,
    color: '#55526d',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    gap: 10,
    marginTop: 30,
  },
  button: {
    minHeight: 48,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#5b45ed',
    borderBottomWidth: 3,
    borderBottomColor: '#4734d4',
  },
  secondaryButton: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e4e1f1',
    borderBottomColor: '#dedbed',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryButtonText: {
    color: '#201d39',
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.65,
  },
  form: {
    width: '100%',
    flex: 1,
    justifyContent: 'center',
    paddingTop: 42,
  },
  categoryPage: {
    width: '100%',
    flex: 1,
    paddingTop: 8,
  },
  categoryTitle: {
    marginTop: 22,
    color: '#1e1b36',
    fontSize: 20,
    lineHeight: 23,
    fontWeight: '800',
    letterSpacing: -0.7,
    textAlign: 'left',
  },
  categoryDescription: {
    marginTop: 10,
    color: '#55526d',
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'left',
  },
  progressHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  progressBack: {
    width: 20,
    color: '#55526d',
    fontSize: 26,
    lineHeight: 28,
    textAlign: 'center',
  },
  progressBars: {
    flex: 1,
    flexDirection: 'row',
    gap: 5,
  },
  progressBar: {
    flex: 1,
    height: 6,
    borderRadius: 4,
    backgroundColor: '#e5e3ef',
  },
  progressBarActive: {
    backgroundColor: '#5b45ed',
  },
  topicList: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 18,
  },
  topicChip: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e2dfed',
    borderRadius: 22,
    backgroundColor: '#ffffff',
  },
  selectedTopicChip: {
    borderColor: '#5b45ed',
    backgroundColor: '#f0edff',
  },
  topicIcon: {
    fontSize: 13,
  },
  topicLabel: {
    color: '#201d39',
    fontSize: 11,
    fontWeight: '700',
  },
  selectedTopicLabel: {
    color: '#5040c9',
  },
  topicCheck: {
    color: '#5040c9',
    fontSize: 12,
    fontWeight: '800',
  },
  topicCount: {
    alignSelf: 'flex-end',
    marginTop: 8,
    marginBottom: 8,
    color: '#77748e',
    fontSize: 10,
    fontWeight: '600',
  },
  logoutButton: {
    alignItems: 'center',
    paddingTop: 12,
  },
  logoutText: {
    color: '#68657c',
    fontSize: 12,
    fontWeight: '600',
  },
  error: {
    marginTop: 12,
    marginBottom: 4,
    color: '#b42336',
    fontSize: 13,
    textAlign: 'center',
  },
  textButton: {
    alignItems: 'center',
    paddingVertical: 18,
  },
  switchText: {
    color: '#5040c9',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  backButton: {
    alignItems: 'center',
    paddingVertical: 5,
  },
  backText: {
    color: '#68657c',
    fontSize: 13,
    fontWeight: '600',
  },
});
