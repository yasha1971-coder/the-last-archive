/* zs1.c - the world as ONE zstd frame (level 19, zstd 1.5.7) for the CRYSTAL screen: the "route" a relative-offset
 * stream has to walk. Input: the world's ACEAPEX archive (decoded whole with the C99 decoder), output: world1.zst.
 *   zs1 <ax.bin> <world1.zst> */
#include <stdio.h>
#include <stdlib.h>
#include <zstd.h>
#include "aceapex_decode.h"
int main(int c, char** v){
    if (c != 3) { fprintf(stderr, "usage: zs1 ax.bin world1.zst\n"); return 2; }
    FILE* f = fopen(v[1], "rb"); if (!f) { perror(v[1]); return 1; } fseek(f, 0, SEEK_END); long n = ftell(f); fseek(f, 0, SEEK_SET);
    unsigned char* a = malloc(n); if (fread(a, 1, n, f) != (size_t)n) { perror("read"); return 1; } fclose(f);
    aceapex_dec_t* d = aceapex_dec_open(a, n); if (!d) { fprintf(stderr, "ax open failed\n"); return 1; }
    size_t raw = (size_t)aceapex_dec_size(d); unsigned char* r = malloc(raw); if (aceapex_dec_region(d, r, raw, 0, raw) != (int64_t)raw) { fprintf(stderr, "decode failed\n"); return 1; }
    size_t cap = ZSTD_compressBound(raw); unsigned char* z = malloc(cap); ZSTD_CCtx* cc = ZSTD_createCCtx();
    ZSTD_CCtx_setParameter(cc, ZSTD_c_compressionLevel, 19); ZSTD_CCtx_setParameter(cc, ZSTD_c_checksumFlag, 0); ZSTD_CCtx_setParameter(cc, ZSTD_c_nbWorkers, 0);
    size_t zn = ZSTD_compress2(cc, z, cap, r, raw); if (ZSTD_isError(zn)) { fprintf(stderr, "%s\n", ZSTD_getErrorName(zn)); return 1; }
    f = fopen(v[2], "wb"); fwrite(z, 1, zn, f); fclose(f);
    printf("world as one zstd frame: %zu B of %zu B (%.2f %%)\n", zn, raw, 100.0 * zn / raw); return 0;
}
