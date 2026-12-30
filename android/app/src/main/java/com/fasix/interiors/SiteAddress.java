package com.fasix.interiors;

import java.net.URI;
import java.util.Locale;

/** Checks and tidies the website address. */
final class SiteAddress {
    private SiteAddress() {}

    /** Returns "scheme://host[:port]", or null when the text is not a usable address. */
    static String clean(String text) {
        String s = text == null ? "" : text.trim();
        if (s.isEmpty()) return null;
        if (!s.contains("://")) s = (isLocal(s.split("[:/]", 2)[0]) ? "http://" : "https://") + s;
        try {
            URI u = new URI(s);
            String scheme = String.valueOf(u.getScheme()).toLowerCase(Locale.ROOT), host = u.getHost();
            if (host == null || u.getUserInfo() != null || u.getPort() > 65535) return null;
            host = host.toLowerCase(Locale.ROOT);
            if (!isLocal(host) && !(scheme.equals("https") && host.contains("."))) return null;
            if (!scheme.equals("https") && !scheme.equals("http")) return null;
            boolean usual = u.getPort() == -1 || u.getPort() == (scheme.equals("https") ? 443 : 80);
            return scheme + "://" + host + (usual ? "" : ":" + u.getPort());
        } catch (Exception e) {
            return null;
        }
    }

    static boolean sameSite(String site, String url) {
        try {
            return site != null && site.equals(clean(new URI(url).resolve("/").toString()));
        } catch (Exception e) {
            return false;
        }
    }

    /** This phone or the local network, where a test server has no certificate. */
    static boolean isLocal(String host) {
        if (host.equalsIgnoreCase("localhost")) return true;
        String[] p = host.split("\\.", -1);
        if (p.length != 4) return false;
        int[] n = new int[4];
        for (int i = 0; i < 4; i++) {
            if (!p[i].matches("\\d{1,3}")) return false;
            n[i] = Integer.parseInt(p[i]);
            if (n[i] > 255) return false;
        }
        return n[0] == 127 || n[0] == 10 || (n[0] == 192 && n[1] == 168) || (n[0] == 172 && n[1] >= 16 && n[1] <= 31);
    }
}
