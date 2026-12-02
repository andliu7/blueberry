package dev.andliu.blueberry.shield

import android.app.Activity
import android.content.Intent
import android.graphics.drawable.Drawable
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.widget.BaseAdapter
import android.widget.CheckBox
import android.widget.ImageView
import android.widget.ListView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.updatePadding
import dev.andliu.blueberry.R

/**
 * The installed-apps picker behind pickApps(). Lists only apps with a launcher
 * icon, found through the <queries> LAUNCHER intent in the manifest, so no
 * QUERY_ALL_PACKAGES is needed. Returns the opaque selection string.
 */
class AppPickerActivity : AppCompatActivity() {
    private data class Row(val pkg: String, val label: String, val icon: Drawable)

    private lateinit var rows: List<Row>
    private val chosen = linkedSetOf<String>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.shield_picker)
        val root = findViewById<View>(R.id.picker_root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.updatePadding(top = bars.top, bottom = bars.bottom, left = bars.left, right = bars.right)
            insets
        }

        chosen += savedInstanceState?.getStringArrayList(STATE_CHOSEN)
            ?: SelectionCodec.decode(intent.getStringExtra(EXTRA_SELECTION))

        val pm = packageManager
        val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        rows = pm.queryIntentActivities(launcher, 0)
            .map { it.activityInfo.applicationInfo }
            .filter { it.packageName != packageName }
            .distinctBy { it.packageName }
            .map { Row(it.packageName, pm.getApplicationLabel(it).toString(), pm.getApplicationIcon(it)) }
            .sortedBy { it.label.lowercase() }

        val list = findViewById<ListView>(R.id.picker_list)
        val adapter = Adapter()
        list.adapter = adapter
        list.setOnItemClickListener { _, _, position, _ ->
            val pkg = rows[position].pkg
            if (!chosen.remove(pkg)) chosen += pkg
            adapter.notifyDataSetChanged()
            updateCount()
        }
        findViewById<View>(R.id.picker_cancel).setOnClickListener {
            setResult(Activity.RESULT_CANCELED)
            finish()
        }
        findViewById<View>(R.id.picker_done).setOnClickListener {
            // Packages chosen earlier that are no longer installed are dropped here.
            val installed = rows.map { it.pkg }.toSet()
            setResult(
                Activity.RESULT_OK,
                Intent().putExtra(EXTRA_SELECTION, SelectionCodec.encode(chosen.filter { it in installed })),
            )
            finish()
        }
        updateCount()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putStringArrayList(STATE_CHOSEN, ArrayList(chosen))
    }

    private fun updateCount() {
        val n = chosen.count { c -> rows.any { it.pkg == c } }
        findViewById<TextView>(R.id.picker_count).text =
            resources.getQuantityString(R.plurals.shield_picker_count, n, n)
    }

    private inner class Adapter : BaseAdapter() {
        override fun getCount() = rows.size
        override fun getItem(position: Int) = rows[position]
        override fun getItemId(position: Int) = position.toLong()
        override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
            val v = convertView ?: layoutInflater.inflate(R.layout.shield_picker_row, parent, false)
            val row = rows[position]
            v.findViewById<ImageView>(R.id.row_icon).setImageDrawable(row.icon)
            v.findViewById<TextView>(R.id.row_label).text = row.label
            v.findViewById<CheckBox>(R.id.row_check).isChecked = row.pkg in chosen
            return v
        }
    }

    companion object {
        const val EXTRA_SELECTION = "dev.andliu.blueberry.shield.SELECTION"
        private const val STATE_CHOSEN = "chosen"
    }
}
