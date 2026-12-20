import { useCallback, useState } from 'react';
import {
  AllergenKey,
  DietPreferenceKey,
  FamilyMemberProfile,
  FamilyMemberRole,
  HealthGoalMode,
  UserProfilePreferences,
} from '../types/ingredient';
import {
  applyMemberToProfile,
  ensureFamilyMembers,
  getActiveFamilyMember,
} from '../utils/extraFeatures';
import { DEFAULT_PROFILE, loadProfile, saveProfile } from '../utils/storage';

export function useProfile() {
  const [profile, setProfile] = useState<UserProfilePreferences>(loadProfile);

  const persist = useCallback((next: UserProfilePreferences) => {
    setProfile(next);
    saveProfile(next);
  }, []);

  const familyMembers = ensureFamilyMembers(profile);
  const activeMember = getActiveFamilyMember(profile);

  const selectFamilyMember = useCallback(
    (memberId: string) => {
      const members = ensureFamilyMembers(profile);
      const target = members.find((m) => m.id === memberId);
      if (!target) return;
      persist(applyMemberToProfile(profile, target));
    },
    [profile, persist]
  );

  const addFamilyMember = useCallback(
    (name: string, role: FamilyMemberRole = 'custom') => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const goalByRole: Record<FamilyMemberRole, HealthGoalMode> = {
        adult: 'balanced',
        child: 'kids',
        elderly: 'balanced',
        diabetic: 'diabetic',
        custom: 'balanced',
      };
      const dietsByRole: Record<FamilyMemberRole, DietPreferenceKey[]> = {
        adult: ['vegetarian'],
        child: ['vegetarian'],
        elderly: ['vegetarian', 'lowSodium'],
        diabetic: ['vegetarian', 'lowSugar'],
        custom: ['vegetarian'],
      };
      const newMember: FamilyMemberProfile = {
        id: `member-${Date.now()}`,
        name: cleanName,
        role,
        allergies: [],
        diets: dietsByRole[role],
        healthGoal: goalByRole[role],
      };
      const members = [...ensureFamilyMembers(profile), newMember];
      persist(
        applyMemberToProfile({ ...profile, familyMembers: members }, newMember)
      );
    },
    [profile, persist]
  );

  const toggleAllergy = useCallback(
    (key: AllergenKey) => {
      const current = getActiveFamilyMember(profile);
      const exists = current.allergies.includes(key);
      const nextAllergies = exists
        ? current.allergies.filter((item) => item !== key)
        : [...current.allergies, key];
      persist(applyMemberToProfile(profile, { ...current, allergies: nextAllergies }));
    },
    [profile, persist]
  );

  const toggleDiet = useCallback(
    (key: DietPreferenceKey) => {
      const current = getActiveFamilyMember(profile);
      const exists = current.diets.includes(key);
      const nextDiets = exists
        ? current.diets.filter((item) => item !== key)
        : [...current.diets, key];
      persist(applyMemberToProfile(profile, { ...current, diets: nextDiets }));
    },
    [profile, persist]
  );

  const setHealthGoal = useCallback(
    (healthGoal: HealthGoalMode) => {
      const current = getActiveFamilyMember(profile);
      persist(applyMemberToProfile(profile, { ...current, healthGoal }));
    },
    [profile, persist]
  );

  const resetProfile = useCallback(() => {
    persist({ ...DEFAULT_PROFILE, updatedAt: new Date().toISOString() });
  }, [persist]);

  const refreshProfile = useCallback(() => {
    setProfile(loadProfile());
  }, []);

  return {
    profile,
    familyMembers,
    activeMember,
    selectFamilyMember,
    addFamilyMember,
    toggleAllergy,
    toggleDiet,
    setHealthGoal,
    resetProfile,
    refreshProfile,
    saveAll: persist,
  };
}
