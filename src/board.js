import './board/core.js'
import './board/toolbar.js'
import './board/view.js'
import './board/render.js'
import { init as init_presence } from './board/presence.js'
import './board/docops.js'
import './board/textedit.js'
import './board/mindmap.js'
import './board/tables.js'
import './board/arrange.js'
import './board/eraser.js'
import './board/props.js'
import './board/snap.js'
import { init as init_pointer } from './board/pointer.js'
import './board/clipboard.js'
import './board/keyboard.js'
import { init as init_exporter } from './board/exporter.js'
import { init as init_menus } from './board/menus.js'
import './board/libpanel.js'
import './board/live.js'
import { init as init_discussion } from './board/discussion.js'
import './board/a11y.js'
import './board/stickies.js'
import { init as init_history } from './board/history.js'
import { init as init_meeting } from './board/meeting.js'
import { init as init_trash } from './board/trash.js'
import { init as init_minimap } from './board/minimap.js'
import { init as init_search } from './board/search.js'
import { init as init_wiring } from './board/wiring.js'

init_presence()
init_pointer()
init_exporter()
init_menus()
init_discussion()
init_history()
init_meeting()
init_trash()
init_minimap()
init_search()
init_wiring()
