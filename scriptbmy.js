"use strict";

/* ==========================================
   BMY - BUSINESS MANAGEMENT BY YEFSATECH
   Complete frontend application
========================================== */


/* ==========================================
   1. GENERAL HELPERS
========================================== */

function $(id) {
    return document.getElementById(id);
}

function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
}
function makeId() {
    if (crypto.randomUUID) {
        return crypto.randomUUID();
    }

    return Date.now().toString(36) +
        Math.random().toString(36).slice(2);
}

function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[character]));
}

function date() {
    return new Date().toLocaleDateString(undefined, {