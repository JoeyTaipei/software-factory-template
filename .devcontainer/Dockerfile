# Keep this tag identical to "packageManager" in package.json (CI reads that field).
FROM oven/bun:1.3.14

USER root

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    curl \
    ca-certificates \
    python3 \
    build-essential \
    lcov \
    && rm -rf /var/lib/apt/lists/*

# Playwright browsers in a shared path so the non-root "bun" user can use them.
# Keep the version identical to @playwright/test in package.json.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN bunx playwright@1.59.1 install --with-deps chromium \
    && chmod -R a+rx /ms-playwright

USER bun

# Qlty CLI for static analysis (qlty smells).
RUN curl -fsSL https://qlty.sh | bash
ENV PATH="/home/bun/.qlty/bin:${PATH}"
