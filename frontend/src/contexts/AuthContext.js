// src/contexts/AuthContext.js
// Keeps the signed-in person in AsyncStorage, which works on phones and on the
// web (window.localStorage does not exist on iOS or Android, so the app used to
// fail there on start). The API client reads the same keys.
import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const AuthContext = createContext(null);

const STORAGE_KEYS = {
  access: 'sitego_access_token',
  refresh: 'sitego_refresh_token',
  user: 'sitego_user',
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const signIn = async (accessToken, refreshToken, userData) => {
    await AsyncStorage.multiSet([
      [STORAGE_KEYS.access, accessToken],
      [STORAGE_KEYS.refresh, refreshToken],
      [STORAGE_KEYS.user, JSON.stringify(userData)],
    ]);
    setUser(userData);
  };

  const signOut = async () => {
    await AsyncStorage.multiRemove(Object.values(STORAGE_KEYS));
    setUser(null);
  };

  useEffect(() => {
    let alive = true;
    AsyncStorage.multiGet([STORAGE_KEYS.access, STORAGE_KEYS.user])
      .then(([[, access], [, storedUser]]) => {
        if (alive && access && storedUser) setUser(JSON.parse(storedUser));
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
