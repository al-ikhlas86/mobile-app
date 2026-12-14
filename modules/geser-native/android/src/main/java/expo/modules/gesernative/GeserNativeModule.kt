package expo.modules.gesernative

import android.content.Context
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup
import android.widget.HorizontalScrollView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ExpoView
import kotlin.math.abs

class GeserNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GeserNative")
    View(TahanGeserView::class) {}
  }
}

// Wraps one page of the swipeable tabs. The Android pager (react-native-pager-view, Compose based) takes every sideways drag
// before a scroller inside the page can claim it, so wide tables and chip rows could not be scrolled. When a touch starts on
// something that really can scroll sideways, the parents are told not to intercept, which keeps the pager out of that gesture.
// A mostly vertical drag is handed back at once, so the page still scrolls up and down from on top of a table. A sideways
// drag the scroller cannot follow (already at that end) is handed back too.
class TahanGeserView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val ambang = ViewConfiguration.get(context).scaledTouchSlop
  private var awalX = 0f
  private var awalY = 0f
  private var menunggu = false // holding the parents off, direction not known yet

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        awalX = event.rawX
        awalY = event.rawY
        menunggu = adaGeserSamping(this, awalX.toInt(), awalY.toInt(), 0)
        if (menunggu) parent?.requestDisallowInterceptTouchEvent(true)
      }
      MotionEvent.ACTION_MOVE -> if (menunggu) {
        val gerakX = event.rawX - awalX
        val dx = abs(gerakX)
        val dy = abs(event.rawY - awalY)
        if (dy > ambang && dy > dx) {
          menunggu = false
          parent?.requestDisallowInterceptTouchEvent(false)
        } else if (dx > ambang) {
          menunggu = false // sideways: stays blocked until the finger lifts, unless nothing can move that way
          val arah = if (gerakX < 0) 1 else -1
          if (!adaGeserSamping(this, awalX.toInt(), awalY.toInt(), arah)) parent?.requestDisallowInterceptTouchEvent(false)
        }
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> menunggu = false
    }
    return super.dispatchTouchEvent(event)
  }

  /** Is there, under this screen point, a horizontal scroller that can move in `arah` (1, -1, or 0 for either way)? */
  private fun adaGeserSamping(view: View, x: Int, y: Int, arah: Int): Boolean {
    if (view.visibility != View.VISIBLE) return false
    if (view !== this) {
      val letak = IntArray(2)
      view.getLocationOnScreen(letak)
      if (x < letak[0] || x >= letak[0] + view.width || y < letak[1] || y >= letak[1] + view.height) return false
    }
    if (view is HorizontalScrollView) {
      val bisa = if (arah == 0) view.canScrollHorizontally(1) || view.canScrollHorizontally(-1) else view.canScrollHorizontally(arah)
      if (bisa) return true
    }
    if (view is ViewGroup) {
      for (i in 0 until view.childCount) if (adaGeserSamping(view.getChildAt(i), x, y, arah)) return true
    }
    return false
  }
}
