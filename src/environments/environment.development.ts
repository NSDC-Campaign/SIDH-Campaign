// Development environment.
// Requests to `/api` are forwarded to the .NET API (http://localhost:5236)
// by proxy.conf.json, so no CORS configuration is required on the backend.
export const environment = {
  production: false,
  apiBaseUrl: 'http://localhost:5236/api',
 // apiBaseUrl:'https://sidh-h5esftgpaqeeg0cn.canadacentral-01.azurewebsites.net/api'
};
