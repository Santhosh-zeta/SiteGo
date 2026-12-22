// services/location.js - one current GPS fix, on phones and on the web.
import { Platform, PermissionsAndroid } from 'react-native';
import Geolocation from '@react-native-community/geolocation';

const OPTIONS = { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 };

async function askPermission() {
  if (Platform.OS !== 'android') return true;
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    {
      title: 'Location for attendance',
      message: 'SiteGo checks that you are on site when you check in or out.',
      buttonPositive: 'Allow',
      buttonNegative: 'Not now',
    }
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * Resolves to { lat, lng, accuracy } in the shape the API expects.
 * Rejects with a plain message when location is off or not allowed.
 */
export async function getCurrentLocation() {
  if (!(await askPermission())) {
    throw new Error('Location permission is off. Allow it in settings to check in.');
  }
  const geo =
    Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation
      ? navigator.geolocation
      : Geolocation;
  return new Promise((resolve, reject) => {
    geo.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        }),
      (err) =>
        reject(
          new Error(
            err && err.code === 1
              ? 'Location permission is off. Allow it in settings to check in.'
              : 'Could not get your location. Move to open sky and try again.'
          )
        ),
      OPTIONS
    );
  });
}
