# 必须由管理员提供带 sha256 摘要的 Debian bookworm 兼容镜像。
ARG BASE_IMAGE
FROM ${BASE_IMAGE}
SHELL ["/bin/bash","-o","pipefail","-c"]
ARG MATHLIB_COMMIT=c44e0c8ee63ca166450922a373c7409c5d26b00b
ARG LEAN_VERSION=4.19.0
# Lean 发布包校验和由管理员从可信发布渠道核对后提供。
ARG LEAN_ARCHIVE_SHA256
RUN test "$(uname -m)" = x86_64 && [[ "$LEAN_ARCHIVE_SHA256" =~ ^[a-f0-9]{64}$ ]] && \
    apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git zstd xz-utils libgmp10 libstdc++6 && \
    rm -rf /var/lib/apt/lists/* && \
    curl --fail --show-error --silent --location "https://github.com/leanprover/lean4/releases/download/v$LEAN_VERSION/lean-$LEAN_VERSION-linux.tar.zst" -o /tmp/lean.tar.zst && \
    echo "$LEAN_ARCHIVE_SHA256  /tmp/lean.tar.zst" | sha256sum -c - && \
    mkdir -p /opt/lean && tar --zstd -xf /tmp/lean.tar.zst --strip-components=1 -C /opt/lean && rm /tmp/lean.tar.zst
ENV PATH="/opt/lean/bin:$PATH"
RUN git init /opt/mathlib && cd /opt/mathlib && \
    git remote add origin https://github.com/leanprover-community/mathlib4.git && \
    git fetch --depth=1 origin "$MATHLIB_COMMIT" && git checkout --detach FETCH_HEAD && \
    test "$(git rev-parse HEAD)" = "$MATHLIB_COMMIT" && \
    test "$(cat lean-toolchain)" = "leanprover/lean4:v$LEAN_VERSION" && \
    lean --version && lake exe cache get && \
    printf 'import Mathlib\ntheorem om_smoke : True := by trivial\n#print axioms om_smoke\n' > /tmp/om-smoke.lean && \
    lake env lean /tmp/om-smoke.lean && rm /tmp/om-smoke.lean && \
    chmod -R a+rX /opt/lean /opt/mathlib
COPY om-check /usr/local/bin/om-check
RUN chmod 0555 /usr/local/bin/om-check
ENV HOME=/tmp
WORKDIR /opt/mathlib
USER 65534:65534
ENTRYPOINT ["/usr/local/bin/om-check"]
