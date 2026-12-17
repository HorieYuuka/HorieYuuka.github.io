(function () {
  "use strict";

  const VISITOR_CHECK_FAILED_MESSAGE = "The browser check did not complete. Reload the page and try again.";

  function grantFetch(url, init) {
    return window.HYVisitorPass ? window.HYVisitorPass.fetchGrant(url, init) : fetch(url, init);
  }

  function initTabs(root) {
    const buttons = Array.from(root.querySelectorAll("[data-tab-target]"));
    const panels = Array.from(root.querySelectorAll("[data-tab-panel]"));
    if (!buttons.length || !panels.length) {
      return;
    }

    const activate = (tabId) => {
      buttons.forEach((button) => {
        const isActive = button.dataset.tabTarget === tabId;
        button.classList.toggle("is-active", isActive);
        button.setAttribute("aria-selected", String(isActive));
        button.setAttribute("tabindex", isActive ? "0" : "-1");
      });

      panels.forEach((panel) => {
        const isActive = panel.dataset.tabPanel === tabId;
        panel.classList.toggle("is-active", isActive);
        panel.hidden = !isActive;
      });
    };

    buttons.forEach((button) => {
      button.setAttribute("role", "tab");
      button.addEventListener("click", () => activate(button.dataset.tabTarget));
    });

    const tabList = root.querySelector("[role='tablist']");
    if (tabList) {
      tabList.addEventListener("keydown", (event) => {
        const currentIndex = buttons.findIndex((button) => button.classList.contains("is-active"));
        if (currentIndex === -1) {
          return;
        }

        let nextIndex = currentIndex;
        if (event.key === "ArrowRight") {
          nextIndex = (currentIndex + 1) % buttons.length;
        } else if (event.key === "ArrowLeft") {
          nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
        } else {
          return;
        }

        event.preventDefault();
        buttons[nextIndex].focus();
        activate(buttons[nextIndex].dataset.tabTarget);
      });
    }

    const initialButton = buttons.find((button) => button.classList.contains("is-active")) || buttons[0];
    activate(initialButton.dataset.tabTarget);
  }

  function initSortableTable(table) {
    if (table.dataset.sortInitialized === "true") {
      return;
    }

    const headRow = table.tHead && table.tHead.rows[0];
    const body = table.tBodies[0];
    if (!headRow || !body) {
      return;
    }

    const collator = new Intl.Collator(undefined, {
      numeric: true,
      sensitivity: "base",
    });

    const getCellValue = (row, index) => {
      const cell = row.cells[index];
      if (!cell) {
        return "";
      }
      return (cell.dataset.sortValue || cell.textContent || "").trim();
    };

    Array.from(headRow.cells).forEach((cell, index) => {
      if (!cell.hasAttribute("data-sort")) {
        return;
      }

      const label = cell.textContent.trim();
      const sortType = cell.dataset.sortType || "text";
      cell.setAttribute("aria-sort", "none");

      const button = document.createElement("button");
      button.type = "button";
      button.className = "sort-button";
      button.innerHTML = `<span>${label}</span><span class="sort-indicator" aria-hidden="true"></span>`;
      cell.textContent = "";
      cell.appendChild(button);

      button.addEventListener("click", () => {
        const rows = Array.from(body.rows);
        const currentDirection = cell.dataset.sortDirection === "asc" ? "asc" : "desc";
        const nextDirection = currentDirection === "asc" ? "desc" : "asc";

        Array.from(headRow.cells).forEach((header) => {
          header.dataset.sortDirection = "";
          header.setAttribute("aria-sort", "none");
        });

        rows.sort((left, right) => {
          const leftValue = getCellValue(left, index);
          const rightValue = getCellValue(right, index);

          let comparison = 0;
          if (sortType === "number") {
            comparison = Number(leftValue) - Number(rightValue);
          } else {
            comparison = collator.compare(leftValue, rightValue);
          }

          return nextDirection === "asc" ? comparison : -comparison;
        });

        rows.forEach((row) => body.appendChild(row));
        cell.dataset.sortDirection = nextDirection;
        cell.setAttribute("aria-sort", nextDirection === "asc" ? "ascending" : "descending");
      });
    });

    table.dataset.sortInitialized = "true";
  }

  function formatNumber(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return "";
    }
    return number.toFixed(3);
  }

  const SCALE_DELTA_MIN = 0.05; // suppress visual noise below this absolute change

  function appendDeltaBadge(cell, current, previous) {
    if (!Number.isFinite(current) || !Number.isFinite(previous)) {
      return;
    }
    const diff = current - previous;
    if (Math.abs(diff) < SCALE_DELTA_MIN) {
      return;
    }
    const badge = document.createElement("span");
    badge.className = `scale-delta-badge ${diff > 0 ? "is-up" : "is-down"}`;
    const arrow = diff > 0 ? "↑" : "↓";
    badge.textContent = `${arrow}${Math.abs(diff).toFixed(2)}`;
    badge.setAttribute(
      "title",
      `Previous: ${previous.toFixed(3)} → Current: ${current.toFixed(3)} (Δ ${diff >= 0 ? "+" : ""}${diff.toFixed(3)})`,
    );
    cell.appendChild(document.createTextNode(" "));
    cell.appendChild(badge);
  }

  function buildScaleRow(entry) {
    const row = document.createElement("tr");
    const lowConfidence = entry.lowConfidence === true;
    if (lowConfidence) {
      row.classList.add("is-low-confidence");
    }
    const isNew = entry.previousDiscrimination === undefined
      && entry.previousEasy === undefined
      && entry.previousHard === undefined;
    const cells = [
      { text: entry.title, sortValue: entry.title, isTitle: true },
      { text: entry.difficulty, sortValue: entry.difficulty },
      {
        text: formatNumber(entry.discrimination),
        sortValue: entry.discrimination,
        current: entry.discrimination,
        previous: entry.previousDiscrimination,
      },
      {
        text: formatNumber(entry.easy),
        sortValue: entry.easy,
        current: entry.easy,
        previous: entry.previousEasy,
      },
      {
        text: formatNumber(entry.hard),
        sortValue: entry.hard,
        current: entry.hard,
        previous: entry.previousHard,
      },
    ];

    cells.forEach((cellData) => {
      const cell = document.createElement("td");
      cell.textContent = cellData.text;
      cell.dataset.sortValue = String(cellData.sortValue ?? "");
      if (cellData.isTitle) {
        if (lowConfidence) {
          const badge = document.createElement("span");
          badge.className = "scale-low-confidence-badge";
          badge.setAttribute(
            "title",
            "Low-confidence estimate — either sample size is small or success/fail counts are too one-sided to pin the difficulty.",
          );
          badge.setAttribute("aria-label", "Low-confidence estimate");
          badge.textContent = "⚠";
          cell.appendChild(document.createTextNode(" "));
          cell.appendChild(badge);
        }
        if (isNew) {
          const newBadge = document.createElement("span");
          newBadge.className = "scale-new-badge";
          newBadge.setAttribute("title", "New chart since the last published update.");
          newBadge.textContent = "NEW";
          cell.appendChild(document.createTextNode(" "));
          cell.appendChild(newBadge);
        }
      } else if (cellData.previous !== undefined) {
        appendDeltaBadge(cell, Number(cellData.current), Number(cellData.previous));
      }
      row.appendChild(cell);
    });

    return row;
  }

  const IR_BADGE_LABELS = { lr2: "LR2", tachi: "TACHI", minir: "MIN" };

  function appendIrBadges(cell, ir) {
    if (!Array.isArray(ir) || ir.length === 0) {
      return;
    }
    for (const source of ir) {
      const key = String(source || "").toLowerCase();
      const label = IR_BADGE_LABELS[key];
      if (!label) {
        continue;
      }
      const badge = document.createElement("span");
      badge.className = `player-ir-badge ir-${key}`;
      badge.textContent = label;
      badge.setAttribute("title", `IR source: ${label}`);
      cell.appendChild(document.createTextNode(" "));
      cell.appendChild(badge);
    }
  }

  function buildPlayerRow(entry) {
    const row = document.createElement("tr");
    const nickCell = document.createElement("td");
    nickCell.textContent = entry.nick || "";
    nickCell.dataset.sortValue = (entry.nick || "").toLowerCase();
    appendIrBadges(nickCell, entry.ir);
    row.appendChild(nickCell);

    const rest = [
      { text: entry.dani || "—", sortValue: entry.dani || "" },
      { text: formatNumber(entry.skill), sortValue: entry.skill ?? -Infinity },
      { text: formatNumber(entry.ceiling), sortValue: entry.ceiling ?? -Infinity },
      { text: formatNumber(entry.peak), sortValue: entry.peak ?? -Infinity },
    ];
    rest.forEach((cellData) => {
      const cell = document.createElement("td");
      cell.textContent = cellData.text;
      cell.dataset.sortValue = String(cellData.sortValue ?? "");
      row.appendChild(cell);
    });
    return row;
  }

  const PLAYER_PAGE_SIZE = 100;

  function initPlayerAnalyzer(root) {
    const tables = Array.from(root.querySelectorAll("[data-player-table]"));
    if (!tables.length) {
      return;
    }

    tables.forEach((table) => {
      const source = table.dataset.source;
      const mode = table.dataset.playerTable;
      if (!source) {
        return;
      }
      const tbody = table.tBodies[0];
      if (!tbody) {
        return;
      }
      const searchInput = root.querySelector(`[data-player-search='${mode}']`);
      const countTarget = root.querySelector(`[data-player-count='${mode}']`);

      fetch(source)
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Failed to load ${source}`);
          }
          return response.json();
        })
        .then((entries) => {
          // Default sort: skill descending so the leaderboard view is the entry experience.
          entries.sort((a, b) => (b.skill ?? -Infinity) - (a.skill ?? -Infinity));

          const fragment = document.createDocumentFragment();
          entries.forEach((entry) => {
            const row = buildPlayerRow(entry);
            row.dataset.searchKey = (entry.nick || "").toLowerCase();
            fragment.appendChild(row);
          });
          tbody.replaceChildren(fragment);

          const tableWrap = table.closest(".player-stats-table-wrap");
          const pagination = document.createElement("div");
          pagination.className = "player-pagination";
          pagination.innerHTML = `
            <span class="player-pagination-info"></span>
            <button type="button" class="player-pagination-button" data-page-action="prev">← Prev</button>
            <span class="player-pagination-page"></span>
            <button type="button" class="player-pagination-button" data-page-action="next">Next →</button>
          `;
          if (tableWrap && tableWrap.parentNode) {
            tableWrap.parentNode.insertBefore(pagination, tableWrap);
          }
          const infoEl = pagination.querySelector(".player-pagination-info");
          const pageEl = pagination.querySelector(".player-pagination-page");
          const prevBtn = pagination.querySelector('[data-page-action="prev"]');
          const nextBtn = pagination.querySelector('[data-page-action="next"]');

          let currentPage = 1;
          let currentQuery = "";

          function render() {
            const rows = Array.from(tbody.rows);
            const matched = [];
            for (const row of rows) {
              const ok = !currentQuery || (row.dataset.searchKey || "").includes(currentQuery);
              if (ok) {
                matched.push(row);
              }
            }
            const total = matched.length;
            const totalPages = Math.max(1, Math.ceil(total / PLAYER_PAGE_SIZE));
            if (currentPage > totalPages) currentPage = totalPages;
            if (currentPage < 1) currentPage = 1;
            const start = (currentPage - 1) * PLAYER_PAGE_SIZE;
            const end = Math.min(start + PLAYER_PAGE_SIZE, total);

            for (const row of rows) {
              row.hidden = true;
            }
            for (let i = start; i < end; i++) {
              matched[i].hidden = false;
            }

            infoEl.textContent = total > 0
              ? `${(start + 1).toLocaleString()}–${end.toLocaleString()} of ${total.toLocaleString()}`
              : "0 results";
            pageEl.textContent = `Page ${currentPage} / ${totalPages}`;
            prevBtn.disabled = currentPage <= 1;
            nextBtn.disabled = currentPage >= totalPages;

            if (countTarget) {
              countTarget.textContent = currentQuery
                ? `${total.toLocaleString()} / ${entries.length.toLocaleString()} players`
                : `${entries.length.toLocaleString()} players`;
            }
          }

          function applyFilter(query) {
            currentQuery = (query || "").trim().toLowerCase();
            currentPage = 1;
            render();
          }

          prevBtn.addEventListener("click", () => {
            currentPage -= 1;
            render();
          });
          nextBtn.addEventListener("click", () => {
            currentPage += 1;
            render();
          });

          applyFilter("");
          initSortableTable(table);

          // After a sort header is clicked (event bubbles up after initSortableTable's
          // own button-level handler reorders DOM rows), reset to page 1 and re-render
          // so pagination reflects the new top-of-list.
          const headRow = table.tHead && table.tHead.rows[0];
          if (headRow) {
            headRow.addEventListener("click", (event) => {
              if (event.target.closest(".sort-button")) {
                currentPage = 1;
                render();
              }
            });
          }

          if (searchInput) {
            let timer = null;
            searchInput.addEventListener("input", () => {
              clearTimeout(timer);
              timer = setTimeout(() => applyFilter(searchInput.value), 80);
            });
          }
        })
        .catch((error) => {
          tbody.innerHTML = `<tr><td colspan="5">Failed to load player data.</td></tr>`;
          console.error(error);
        });
    });
  }

  function initScaleAnalyzer(root) {
    const tables = Array.from(root.querySelectorAll("[data-scale-table]"));
    if (!tables.length) {
      return;
    }

    tables.forEach((table) => {
      const source = table.dataset.source;
      if (!source) {
        return;
      }

      const tbody = table.tBodies[0];
      if (!tbody) {
        return;
      }

      fetch(source)
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Failed to load ${source}`);
          }
          return response.json();
        })
        .then((entries) => {
          const collator = new Intl.Collator(undefined, {
            numeric: true,
            sensitivity: "base",
          });

          entries.sort((left, right) => collator.compare(left.title, right.title));
          const fragment = document.createDocumentFragment();
          entries.forEach((entry) => fragment.appendChild(buildScaleRow(entry)));
          tbody.replaceChildren(fragment);

          const countTarget = root.querySelector(`[data-tab-count='${table.dataset.scaleTable}']`);
          if (countTarget) {
            countTarget.textContent = `${entries.length.toLocaleString()} charts`;
          }

          initSortableTable(table);
        })
        .catch((error) => {
          tbody.innerHTML = `<tr><td colspan="5">Failed to load data.</td></tr>`;
          console.error(error);
        });
    });
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function formatBytes(value) {
    const size = Number(value);
    if (!Number.isFinite(size) || size < 0) {
      return "";
    }

    if (size < 1024) {
      return `${size} B`;
    }

    const units = ["KB", "MB", "GB", "TB"];
    let normalized = size / 1024;
    let unitIndex = 0;

    while (normalized >= 1024 && unitIndex < units.length - 1) {
      normalized /= 1024;
      unitIndex += 1;
    }

    const digits = normalized >= 100 ? 0 : normalized >= 10 ? 1 : 2;
    return `${normalized.toFixed(digits)} ${units[unitIndex]}`;
  }

  function formatTimestamp(value) {
    if (!value) {
      return "";
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "";
    }

    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function buildArchiveRow(entry, options = {}) {
    const row = document.createElement("tr");
    const sizeLabel = formatBytes(entry.sizeBytes);
    const fileId = entry.id || "";
    const isDownloading = options.downloadingFileId === fileId;
    const primaryName = entry.title
      ? `${entry.title}${entry.subtitle ? ` ${entry.subtitle}` : ""}`
      : (entry.name || "");
    const displayName = primaryName || entry.name || "";
    const artistName = entry.artist || "";
    const downloadLabel = displayName ? `Download ${displayName}` : "Download file";
    const columnMode = options.columnMode || "name-size-download";
    const nameMarkup = options.showSecondaryName && entry.artist && entry.title && entry.name && entry.title !== entry.name
        ? `<div class="archive-name-primary">${escapeHtml(displayName)}</div><div class="archive-name-secondary">${escapeHtml(entry.artist)} · ${escapeHtml(entry.name)}</div>`
        : escapeHtml(displayName);
    const middleCell = columnMode === "name-artist-download"
      ? `<td data-sort-value="${escapeHtml(artistName)}">${escapeHtml(artistName)}</td>`
      : `<td data-sort-value="${escapeHtml(String(entry.sizeBytes || ""))}">${escapeHtml(sizeLabel)}</td>`;

    row.innerHTML = `
      <td data-sort-value="${escapeHtml(displayName)}">${nameMarkup}</td>
      ${middleCell}
      <td data-sort-value="${escapeHtml(displayName)}">
        ${fileId ? `
          <button
            type="button"
            class="archive-download-link"
            data-archive-download
            data-file-id="${escapeHtml(fileId)}"
            aria-label="${escapeHtml(downloadLabel)}"
            title="${escapeHtml(downloadLabel)}"
            ${isDownloading ? "disabled" : ""}>
            <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M8 2.5v7"></path>
              <path d="M5.5 7.5 8 10l2.5-2.5"></path>
              <path d="M3 12.5h10"></path>
            </svg>
          </button>
        ` : ""}
      </td>
    `;

    return row;
  }

  function initArchiveSearch(root) {
    if (root.dataset.archiveSearchInitialized === "true") {
      return;
    }

    const source = root.dataset.source;
    const input = root.querySelector("[data-archive-search-input]");
    const submitButton = root.querySelector("[data-archive-search-submit]");
    const clearButton = root.querySelector("[data-archive-search-clear]");
    const resultBody = root.querySelector("[data-archive-search-results]");
    const summary = root.querySelector("[data-archive-search-summary]");
    const emptyState = root.querySelector("[data-archive-search-empty]");
    const status = root.querySelector("[data-archive-search-status]");
    const pagination = root.querySelector("[data-archive-search-pagination]");
    const pageList = root.querySelector("[data-archive-page-list]");
    const prevButton = root.querySelector("[data-archive-page-prev]");
    const nextButton = root.querySelector("[data-archive-page-next]");
    const browserLabel = root.dataset.browserLabel || "Files";
    const itemLabelPlural = root.dataset.itemLabelPlural || "items";
    const pageLimit = Number(root.dataset.pageLimit || "100");
    const downloadGrantPathTemplate = root.dataset.downloadGrantPathTemplate || "/api/v1/files/{id}/download-grants";
    const columnMode = root.dataset.columnMode || "name-size-download";
    const showSecondaryName = root.dataset.showSecondaryName === "true";

    if (!source || !input || !submitButton || !clearButton || !resultBody || !summary || !emptyState || !status || !pagination || !pageList || !prevButton || !nextButton) {
      return;
    }

    const apiOrigin = new URL(source, window.location.href).origin;
    let entries = [];
    let hasMore = true;
    let isLoading = false;
    let activeQuery = "";
    let loadError = "";
    let currentPage = 1;
    let currentOffset = 0;
    let downloadingFileId = "";
    let statusMessage = "";
    const isLocalDevHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
    const titleLabel = browserLabel;
    const nounPlural = itemLabelPlural;

    const setOptionalText = (element, text) => {
      element.textContent = text;
      element.hidden = !text;
    };

    const getRequestUrl = () => {
      const url = new URL(source, window.location.href);
      url.searchParams.set("limit", String(pageLimit));
      url.searchParams.set("offset", String(currentOffset));
      if (activeQuery) {
        url.searchParams.set("q", activeQuery);
      }
      return url.toString();
    };

    const render = () => {
      const fragment = document.createDocumentFragment();
      entries.forEach((entry) => fragment.appendChild(buildArchiveRow(entry, { downloadingFileId, columnMode, showSecondaryName })));
      resultBody.replaceChildren(fragment);
      const loadedCount = entries.length.toLocaleString();
      const summaryText = loadError
        ? `Failed to load ${titleLabel}.`
        : activeQuery
          ? `Showing ${loadedCount} ${nounPlural} for "${activeQuery}" on page ${currentPage}.`
          : "";

      const statusText = loadError
        ? loadError
        : isLoading
          ? `Loading ${nounPlural}...`
          : statusMessage;
      setOptionalText(summary, summaryText);
      setOptionalText(status, statusText);
      emptyState.hidden = entries.length > 0;
      if (!emptyState.hidden) {
        emptyState.textContent = loadError
          ? `The file list could not be reached.`
          : activeQuery
            ? `No ${nounPlural} matched the current search.`
            : `No ${nounPlural} are available right now.`;
      }

      prevButton.disabled = isLoading || currentPage <= 1;
      nextButton.disabled = isLoading || !hasMore;
      submitButton.disabled = isLoading;
      clearButton.disabled = isLoading || (!activeQuery && !input.value.trim());
    };

    const renderPagination = () => {
      pageList.replaceChildren();
      const pageBlockSize = 10;
      const blockStart = Math.floor((currentPage - 1) / pageBlockSize) * pageBlockSize + 1;
      const blockEnd = hasMore
        ? blockStart + pageBlockSize - 1
        : Math.min(blockStart + pageBlockSize - 1, currentPage);

      for (let page = blockStart; page <= blockEnd; page += 1) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `btn archive-page-button${page === currentPage ? " is-active" : ""}`;
        button.textContent = String(page);
        button.disabled = isLoading || page === currentPage;
        button.addEventListener("click", () => loadPage(page));
        pageList.appendChild(button);
      }
    };

    const loadPage = (page) => {
      if (isLoading) {
        return;
      }

      currentPage = Math.max(1, page);
      currentOffset = (currentPage - 1) * pageLimit;
      isLoading = true;
      loadError = "";
      statusMessage = "";
      render();
      renderPagination();

      fetch(getRequestUrl(), {
        credentials: "include",
      })
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Failed to load ${response.url}`);
          }
          return response.json();
        })
        .then((payload) => {
          const items = Array.isArray(payload.items)
            ? payload.items
            : Array.isArray(payload.files)
              ? payload.files
              : [];

          entries = items;
          hasMore = Boolean(payload.hasMore);
          render();
          renderPagination();
        })
        .catch((error) => {
          loadError = isLocalDevHost
            ? "Local Jekyll testing needs this origin to be allowed by the NAS API CORS settings."
            : "Check the NAS API status or CORS configuration.";
          console.error(error);
        })
        .finally(() => {
          isLoading = false;
          render();
          renderPagination();
        });
    };

    const startDownload = (fileId) => {
      if (!fileId || downloadingFileId || isLoading) {
        return;
      }

      downloadingFileId = fileId;
      statusMessage = "";
      render();

      const grantPath = downloadGrantPathTemplate.replace("{id}", encodeURIComponent(fileId));
      const grantUrl = new URL(grantPath, apiOrigin);
      grantFetch(grantUrl.toString(), {
        method: "POST",
        credentials: "include",
      })
        .then(async (response) => {
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) {
            const errorMessage = typeof payload.error === "string" ? payload.error : "";
            if (response.status === 401) {
              throw new Error(VISITOR_CHECK_FAILED_MESSAGE);
            }
            if (response.status === 403) {
              throw new Error("Download request was blocked by the current origin or session policy.");
            }
            if (response.status === 404) {
              throw new Error("The requested file could not be found.");
            }
            throw new Error(errorMessage || "Failed to prepare the download.");
          }

          if (!payload.downloadUrl) {
            throw new Error("The server did not return a download URL.");
          }

          const absoluteDownloadUrl = new URL(payload.downloadUrl, apiOrigin).toString();
          const link = document.createElement("a");
          link.href = absoluteDownloadUrl;
          link.style.display = "none";
          document.body.appendChild(link);
          link.click();
          link.remove();
        })
        .catch((error) => {
          statusMessage = error.message || "Failed to prepare the download.";
          console.error(error);
        })
        .finally(() => {
          downloadingFileId = "";
          render();
        });
    };

    const runSearch = () => {
      activeQuery = input.value.trim();
      loadPage(1);
    };

    const clearSearch = () => {
      input.value = "";
      activeQuery = "";
      loadPage(1);
    };

    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        runSearch();
      }
    });

    submitButton.addEventListener("click", runSearch);
    clearButton.addEventListener("click", clearSearch);
    resultBody.addEventListener("click", (event) => {
      const button = event.target.closest("[data-archive-download]");
      if (!(button instanceof HTMLElement)) {
        return;
      }
      startDownload(button.dataset.fileId || "");
    });

    prevButton.addEventListener("click", () => loadPage(currentPage - 1));
    nextButton.addEventListener("click", () => loadPage(currentPage + 1));

    root.dataset.archiveSearchInitialized = "true";
    loadPage(1);
  }

  function initNasDownload(root) {
    if (root.dataset.nasDownloadInitialized === "true") {
      return;
    }

    const apiOrigin = root.dataset.nasOrigin || "";
    const grantPathTemplate = root.dataset.nasGrantPathTemplate || "/api/v1/files/{id}/download-grants";
    const status = root.querySelector("[data-nas-status]");
    const buttons = Array.from(root.querySelectorAll("[data-nas-file]"));
    if (!apiOrigin || !buttons.length) {
      return;
    }

    let isDownloading = false;

    const setStatus = (message, isError) => {
      if (!status) {
        return;
      }
      status.textContent = message || "";
      status.classList.toggle("is-error", Boolean(isError));
    };

    // Same scheme the file API uses for folder listing ids: base64url(JSON({relativePath})).
    const encodeFileId = (relativePath) => {
      const b64 = btoa(unescape(encodeURIComponent(JSON.stringify({ relativePath }))));
      return b64.replace(/=+$/g, "").replace(/\+/g, "-").replace(/\//g, "_");
    };

    const startDownload = (button) => {
      const relativePath = button.dataset.nasFile || "";
      if (!relativePath || isDownloading) {
        return;
      }

      const originalLabel = button.textContent;
      isDownloading = true;
      buttons.forEach((entry) => {
        entry.disabled = true;
      });
      button.textContent = "Preparing...";
      setStatus(`Preparing ${relativePath.split("/").pop()}...`, false);

      const grantPath = grantPathTemplate.replace("{id}", encodeURIComponent(encodeFileId(relativePath)));
      grantFetch(new URL(grantPath, apiOrigin).toString(), {
        method: "POST",
        credentials: "include",
      })
        .then(async (response) => {
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) {
            if (response.status === 401) {
              throw new Error(VISITOR_CHECK_FAILED_MESSAGE);
            }
            if (response.status === 403) {
              throw new Error("Download was blocked by the current origin or session policy.");
            }
            if (response.status === 404) {
              throw new Error("This part is not available on the NAS right now. Use the Pixeldrain link instead.");
            }
            if (response.status === 429) {
              throw new Error("Download quota reached for now. Try again later or use the Pixeldrain link.");
            }
            const errorMessage = typeof payload.error === "string" ? payload.error : "";
            throw new Error(errorMessage || "Failed to prepare the download.");
          }

          if (!payload.downloadUrl) {
            throw new Error("The server did not return a download URL.");
          }

          const link = document.createElement("a");
          link.href = new URL(payload.downloadUrl, apiOrigin).toString();
          link.style.display = "none";
          document.body.appendChild(link);
          link.click();
          link.remove();
          setStatus("Download started.", false);
        })
        .catch((error) => {
          setStatus(error.message || "Failed to prepare the download.", true);
          console.error(error);
        })
        .finally(() => {
          isDownloading = false;
          buttons.forEach((entry) => {
            entry.disabled = false;
          });
          button.textContent = originalLabel;
        });
    };

    root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-nas-file]");
      if (!(button instanceof HTMLElement) || !root.contains(button)) {
        return;
      }
      startDownload(button);
    });

    root.dataset.nasDownloadInitialized = "true";
  }

  // --- Scan report modal (Home package cards) ---------------------------
  // Renders a scan report markdown file into a native <dialog>. Minimal GFM
  // subset: headings, tables, lists (1-level nesting), blockquotes, bold, code.
  function scanEscape(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function scanInline(s) {
    s = scanEscape(s);
    s = s.replace(/`([^`]+)`/g, (_m, c) => "<code>" + c + "</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    return s;
  }

  function scanSplitRow(line) {
    return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
  }

  function scanBuildList(items) {
    let out = "<ul>";
    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      if (it.indent === 0) {
        out += "<li>" + scanInline(it.text);
        let sub = "";
        while (k + 1 < items.length && items[k + 1].indent > 0) {
          sub += "<li>" + scanInline(items[k + 1].text) + "</li>";
          k++;
        }
        if (sub) out += "<ul>" + sub + "</ul>";
        out += "</li>";
      } else {
        out += "<li>" + scanInline(it.text) + "</li>";
      }
    }
    return out + "</ul>";
  }

  function scanRender(md) {
    const lines = md.replace(/\r\n?/g, "\n").split("\n");
    let html = "";
    let i = 0;
    let openDetails = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (/^\s*$/.test(line)) { i++; continue; }
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) { html += "<h" + h[1].length + ">" + scanInline(h[2]) + "</h" + h[1].length + ">"; i++; continue; }
      if (/^\s*\|/.test(line) && i + 1 < lines.length && /-/.test(lines[i + 1]) && /^\s*\|?[\s:|\-]+\|?\s*$/.test(lines[i + 1])) {
        const header = scanSplitRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(scanSplitRow(lines[i])); i++; }
        html += "<table><thead><tr>" + header.map((c) => "<th>" + scanInline(c) + "</th>").join("") +
          "</tr></thead><tbody>" +
          rows.map((r) => "<tr>" + r.map((c) => "<td>" + scanInline(c) + "</td>").join("") + "</tr>").join("") +
          "</tbody></table>";
        continue;
      }
      if (/^-{3,}\s*$/.test(line)) { html += "<hr>"; i++; continue; }
      const det = line.match(/^\s*<details>\s*<summary>(.*)<\/summary>\s*$/);
      if (det) { html += "<details><summary>" + scanInline(det[1]) + "</summary>"; openDetails++; i++; continue; }
      if (/^\s*<\/details>\s*$/.test(line)) { if (openDetails > 0) { html += "</details>"; openDetails--; } i++; continue; }
      if (/^\s*>/.test(line)) {
        const qb = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) { qb.push(lines[i].replace(/^\s*>\s?/, "")); i++; }
        html += "<blockquote>" + scanInline(qb.join(" ")) + "</blockquote>";
        continue;
      }
      if (/^(\s*)-\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^(\s*)-\s+/.test(lines[i])) {
          const m = lines[i].match(/^(\s*)-\s+(.*)$/);
          items.push({ indent: m[1].length, text: m[2] });
          i++;
        }
        html += scanBuildList(items);
        continue;
      }
      const pb = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,6})\s/.test(lines[i]) &&
        !/^\s*\|/.test(lines[i]) && !/^\s*>/.test(lines[i]) && !/^(\s*)-\s+/.test(lines[i]) &&
        !/^-{3,}\s*$/.test(lines[i]) && !/^\s*<\/?details>/.test(lines[i])) { pb.push(lines[i]); i++; }
      if (pb.length) html += "<p>" + scanInline(pb.join(" ")) + "</p>";
    }
    while (openDetails > 0) { html += "</details>"; openDetails--; }
    return html;
  }

  function initScanModals() {
    const buttons = Array.from(document.querySelectorAll("[data-scan]"));
    if (!buttons.length) {
      return;
    }

    let dialog = null;
    let titleEl = null;
    let bodyEl = null;

    const ensureDialog = () => {
      if (dialog) {
        return;
      }
      dialog = document.createElement("dialog");
      dialog.className = "scan-modal";
      dialog.innerHTML =
        '<div class="scan-modal-bar"><span class="scan-modal-title"></span>' +
        '<button type="button" class="scan-modal-close" aria-label="Close">✕</button></div>' +
        '<div class="scan-modal-body"></div>';
      document.body.appendChild(dialog);
      titleEl = dialog.querySelector(".scan-modal-title");
      bodyEl = dialog.querySelector(".scan-modal-body");
      dialog.querySelector(".scan-modal-close").addEventListener("click", () => dialog.close());
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) {
          dialog.close();
        }
      });
    };

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const f = btn.dataset.scan || "";
        if (!f || /[\\/]/.test(f) || f.indexOf("..") >= 0) {
          return;
        }
        ensureDialog();
        titleEl.textContent = f.replace(/\.md$/, "");
        bodyEl.innerHTML = '<p class="scan-modal-status">Loading report&hellip;</p>';
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "");
        }
        fetch("/Resource/Scans/" + encodeURIComponent(f))
          .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
          .then((md) => { bodyEl.innerHTML = scanRender(md); })
          .catch((e) => {
            bodyEl.innerHTML = '<p class="scan-modal-status is-error">Could not load report (' +
              scanEscape(String(e.message || e)) + ").</p>";
          });
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-tab-control]").forEach(initTabs);
    document.querySelectorAll("table.sortable-table").forEach(initSortableTable);
    document.querySelectorAll("[data-scale-analyzer]").forEach(initScaleAnalyzer);
    document.querySelectorAll("[data-player-analyzer]").forEach(initPlayerAnalyzer);
    document.querySelectorAll("[data-archive-search]").forEach(initArchiveSearch);
    document.querySelectorAll("[data-nas-download]").forEach(initNasDownload);
    initScanModals();
  });
})();

