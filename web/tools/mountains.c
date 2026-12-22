// Eroded mountain ranges: tectonic uplift against river incision (implicit stream power), then slope limits and detail.
// cc -O3 tools/mountains.c -o /tmp/mountains && mountains SEED KIND OUT   KIND: alpine | canyon | hills
// OUT holds N*N uint16 heights (0..65535 = 0..1) followed by N*N uint8 of log drainage area.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define N 1024
#define M (N*N)
static float h[M], a[M], k[M], b[M]; static int r[M], nd[M], st[M], hd[M], nx[M]; static unsigned char base[M]; static int seed;
static float hs(int x, int y) { unsigned n = x * 374761393u + y * 668265263u + seed * 1274126177u; n = (n ^ (n >> 13)) * 1274126177u; return ((n ^ (n >> 16)) & 0xffffff) / 16777215.f; }
static float vn(float x, float y) { int i = floorf(x), j = floorf(y); float u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); return (hs(i, j) * (1 - u) + hs(i + 1, j) * u) * (1 - v) + (hs(i, j + 1) * (1 - u) + hs(i + 1, j + 1) * u) * v; }
static float fb(float x, float y, int o) { float s = 0, w = .5, t = 0; while (o--) { s += w * vn(x, y); t += w; x = x * 2.03f + 17; y = y * 2.03f + 9; w *= .5f; } return s / t; }
int main(int c, char **v) {
  seed = atoi(v[1]); int canyon = !strcmp(v[2], "canyon"), hills = !strcmp(v[2], "hills"); const float dx = 5, dt = 1; const int D[8][2] = {{1,0},{-1,0},{0,1},{0,-1},{1,1},{1,-1},{-1,1},{-1,-1}};
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { int q = j * N + i; float x = (i - N / 2) * dx, y = (j - N / 2) * dx, R = hypotf(x, y), w = 700 + (fb(x * .0022f, y * .0022f, 4) - .5f) * 420; base[q] = R < w || i == 0 || j == 0 || i == N - 1 || j == N - 1; h[q] = base[q] ? 0 : (R - w) * .02f + fb(x * .01f, y * .01f, 4) * 6; b[q] = fb(x * .0011f + 7, y * .0011f, 4); k[q] = .55f + 1.1f * fb(x * .006f, y * .006f + 40, 5); }
  int steps = hills ? 420 : canyon ? 420 : 620;
  for (int s = 0; s < steps; s++) {
    memset(nd, 0, sizeof nd); for (int q = 0; q < M; q++) { r[q] = q; a[q] = dx * dx; if (base[q]) continue; float best = 0; int i = q % N, j = q / N; for (int d = 0; d < 8; d++) { int p = (j + D[d][1]) * N + i + D[d][0]; float sl = (h[q] - h[p]) / (d < 4 ? dx : dx * 1.41421f) * (.86f + .28f * hs(q + d * 7, s >> 4)); if (sl > best) { best = sl; r[q] = p; } } }
    for (int q = 0; q < M; q++) hd[q] = -1; for (int q = 0; q < M; q++) if (r[q] != q) { nx[q] = hd[r[q]]; hd[r[q]] = q; }
    int n = 0; for (int q = 0; q < M; q++) if (r[q] == q) st[n++] = q; for (int e = 0; e < n; e++) for (int q = hd[st[e]]; q >= 0; q = nx[q]) st[n++] = q;
    for (int e = n - 1; e >= 0; e--) { int q = st[e]; if (r[q] != q) a[r[q]] += a[q]; }
    float U = hills ? 1.1f : 4.2f, K = hills ? .16f : canyon ? .11f : .22f;
    for (int e = 0; e < n; e++) { int q = st[e]; if (base[q]) continue; int p = r[q]; float up = U * (.25f + 1.6f * b[q]) * dt; if (p == q) { h[q] += up; continue; } float L = (abs(p - q) == 1 || abs(p - q) == N) ? dx : dx * 1.41421f, F = K * k[q] * dt * powf(a[q], .45f) / L; h[q] = (h[q] + up + F * h[p]) / (1 + F); }
    // Hillslopes: soil creep plus a talus limit that differs by rock strength.
    int rep = hills ? 3 : 2; for (int z = 0; z < rep; z++) { memcpy(b + 0, b, 0); for (int j = 1; j < N - 1; j++) for (int i = 1; i < N - 1; i++) { int q = j * N + i; if (base[q]) continue; float lim = (hills ? .55f : canyon ? 1.5f : 1.0f + .5f * (1.6f - k[q])) * dx; for (int d = 0; d < 4; d++) { int p = q + D[d][0] + D[d][1] * N; float g = h[q] - h[p]; if (g > lim) { float m = (g - lim) * .24f; h[q] -= m; if (!base[p]) h[p] += m; } } float cr = hills ? .16f : .022f; h[q] += cr * .25f * (h[q - 1] + h[q + 1] + h[q - N] + h[q + N] - 4 * h[q]); } }
  }
  float mx = 0; for (int q = 0; q < M; q++) if (h[q] > mx) mx = h[q];
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { int q = j * N + i; float x = i * dx, y = j * dx, t = h[q] / mx; if (canyon) { float w = t * 9 + (fb(x * .004f, y * .004f, 3) - .5f) * .7f, f = floorf(w), u = w - f; u = u < .62f ? u * .36f : .223f + (u - .62f) * 2.045f; t = (f + u) / 9.5f; if (t < 0) t = 0; } float e = fmaxf(0, 1 - fabsf(2 * fb(x * .03f, y * .03f, 5) - 1) * 1.6f) * (hills ? .006f : .02f) * fminf(1, t * 8); h[q] = t + e; }
  mx = 0; for (int q = 0; q < M; q++) if (h[q] > mx) mx = h[q];
  static unsigned short o[M]; static unsigned char f[M]; for (int q = 0; q < M; q++) { o[q] = h[q] / mx * 65535; float g = (logf(a[q] / 25) / logf(10)) / 4.2f; f[q] = 255 * (g > 1 ? 1 : g); }
  FILE *w = fopen(v[3], "wb"); fwrite(o, 2, M, w); fwrite(f, 1, M, w); fclose(w); printf("%s %s max %f\n", v[2], v[1], mx); return 0;
}
