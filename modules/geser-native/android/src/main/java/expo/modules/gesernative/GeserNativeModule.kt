package expo.modules.gesernative

import android.content.Context
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup
import android.widget.EditText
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

// Wraps something that holds sideways scrollers (one page of the swipeable tabs, or a wide table). Two things get in the way
// of dragging such a scroller:
//  1. the Android pager (react-native-pager-view, Compose based) takes every sideways drag before the scroller can claim it;
//  2. a text field with centred text reports that it can scroll itself, so it never gives a drag back to the scrollers
//     around it (grade cells: neither sideways nor up and down worked when the finger started on one).
// When a touch starts on something that really can scroll sideways, the parents are told not to intercept until the
// direction is known. Once it is, the field under the finger lets go of the drag (not when the field being edited is
// pressed and held first: that is text selection), and the pager stays out only if the scroller can actually move that way.
class TahanGeserView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val ambang = ViewConfiguration.get(context).scaledTouchSlop
  private var awalX = 0f
  private var awalY = 0f
  private var menunggu = false // direction not known yet
  private var tahan = false // keep the parents from intercepting this gesture
  private var isian: EditText? = null // the text field the touch started on

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        awalX = event.rawX
        awalY = event.rawY
        menunggu = adaGeserSamping(this, awalX.toInt(), awalY.toInt(), 0)
        tahan = menunggu
        isian = if (menunggu) isianDi(this, awalX.toInt(), awalY.toInt()) else null
        if (tahan) parent?.requestDisallowInterceptTouchEvent(true)
      }
      MotionEvent.ACTION_MOVE -> if (menunggu) {
        val gerakX = event.rawX - awalX
        val dx = abs(gerakX)
        val dy = abs(event.rawY - awalY)
        if (dx > ambang || dy > ambang) {
          menunggu = false
          // Clears the field's own "do not intercept" on every view above it, the scrollers included.
          val cepat = event.eventTime - event.downTime < ViewConfiguration.getLongPressTimeout()
          isian?.takeIf { cepat || !it.isFocused }?.parent?.requestDisallowInterceptTouchEvent(false)
          val arah = if (gerakX < 0) 1 else -1
          tahan = dx >= dy && adaGeserSamping(this, awalX.toInt(), awalY.toInt(), arah)
          if (!tahan) parent?.requestDisallowInterceptTouchEvent(false)
        }
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
        menunggu = false
        tahan = false
        isian = null
      }
    }
    val hasil = super.dispatchTouchEvent(event)
    // A field below may hand the drag back on its first move, which would let the pager in: hold on until the lift.
    if (tahan) parent?.requestDisallowInterceptTouchEvent(true)
    return hasil
  }

  private fun kena(view: View, x: Int, y: Int): Boolean {
    if (view.visibility != View.VISIBLE) return false
    if (view === this) return true
    val letak = IntArray(2)
    view.getLocationOnScreen(letak)
    return x >= letak[0] && x < letak[0] + view.width && y >= letak[1] && y < letak[1] + view.height
  }

  /** Is there, under this screen point, a horizontal scroller that can move in `arah` (1, -1, or 0 for either way)? */
  private fun adaGeserSamping(view: View, x: Int, y: Int, arah: Int): Boolean {
    if (!kena(view, x, y)) return false
    if (view is HorizontalScrollView) {
      val bisa = if (arah == 0) view.canScrollHorizontally(1) || view.canScrollHorizontally(-1) else view.canScrollHorizontally(arah)
      if (bisa) return true
    }
    if (view is ViewGroup) {
      for (i in 0 until view.childCount) if (adaGeserSamping(view.getChildAt(i), x, y, arah)) return true
    }
    return false
  }

  private fun isianDi(view: View, x: Int, y: Int): EditText? {
    if (!kena(view, x, y)) return null
    if (view is EditText) return view
    if (view is ViewGroup) {
      for (i in view.childCount - 1 downTo 0) isianDi(view.getChildAt(i), x, y)?.let { return it }
    }
    return null
  }
}
