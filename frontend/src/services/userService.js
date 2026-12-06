import { apiCall } from './api'
export const userService = {
  getUserStats: (userId) => apiCall('/api/users/' + userId + '/stats'),
  updateAvatar: (userId, avatarUrl) => apiCall('/api/users/' + userId + '/avatar', { method: 'PUT', body: JSON.stringify({ avatarUrl }) }),
  updateName: (userId, name) => apiCall('/api/users/' + userId + '/name', { method: 'PUT', body: JSON.stringify({ name }) }),
  updatePassword: (userId, currentPassword, newPassword) => apiCall('/api/users/' + userId + '/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) }),
  deleteUser: (userId) => apiCall('/api/users/' + userId, { method: 'DELETE' }),
}
