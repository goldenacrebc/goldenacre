/**
 * nav-loader.js
 * Builds the site navigation <details> panel from nav.json.
 * In season mode (site_settings.json season_mode: true) the first nav entry
 * becomes "Home" and a "Join Us" link is added pointing to join-us.html.
 * Add <script src="nav-loader.js" defer></script> to every public page header.
 */
(function () {
  function buildNav(links, inSeason) {
    const panel = document.querySelector('.site-menu-panel');
    if (!panel) return;

    const currentPage = window.location.pathname.split('/').pop() || 'index.html';

    // Swap nav links based on season mode
    let navLinks = links.map(function (link) {
      if (inSeason && link.href === 'index.html') {
        return { label: 'Home', href: 'index.html' };
      }
      return link;
    });

    // In season mode insert Join Us after Home
    if (inSeason) {
      const homeIndex = navLinks.findIndex(function (l) { return l.href === 'index.html'; });
      navLinks.splice(homeIndex + 1, 0, { label: 'Join Us', href: 'join-us.html' });
    }

    panel.innerHTML = navLinks
      .map(function (link) {
        const isExternal = /^https?:\/\//i.test(link.href);
        const isCurrent = !isExternal && (
          link.href === currentPage ||
          link.href === currentPage + '#' ||
          (currentPage === '' && link.href === 'index.html')
        );
        const ariaCurrent = isCurrent ? ' aria-current="page"' : '';
        const target = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
        const label = link.label.replace(/&/g, '&amp;');
        return '<a href="' + link.href + '"' + ariaCurrent + target + '>' + label + '</a>';
      })
      .join('\n');
  }

  function init() {
    Promise.all([
      fetch('nav.json').then(function (r) { return r.json(); }),
      fetch('site_settings.json?t=' + Date.now()).then(function (r) { return r.json(); }).catch(function () { return {}; })
    ]).then(function (results) {
      const links = results[0];
      const settings = results[1];
      buildNav(links, settings.season_mode === true);
    }).catch(function (err) {
      console.warn('nav-loader: could not load nav', err);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
